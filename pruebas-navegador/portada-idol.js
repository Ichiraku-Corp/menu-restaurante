// La portada de idol (Edgar, 21/12: eligió la «A · Portada de idol»; pos-portada.js) en la tablet: sin la portada en la base,
// el carnet de siempre; con ella, arriba de Mi perfil su fondo, su avatar en el marco de su nivel, su nombre, el nivel, la
// experiencia, sus tokens, su frase, su estado, sus 3 datos, la vitrina, su mascota, sus corazones y sus regalos. En la tablet
// de pie (601×962), la caja acostada (962×601: la portada chica en la barra y en grande al tocarla) y el teléfono (390×844:
// las secciones a la vista sin bajar), sin nada encimado. «Personalizar» con candados y precios, una compra con su
// confirmación (cobra una vez), la visita a una compañera desde el Top maid (corazón y regalo), la mascota que salta al
// cumplir una misión y el gorro navideño. Con el Supabase falso y las funciones falsas de recorrido-shibu.js.
// Uso: node pruebas-navegador/portada-idol.js   (CAPTURA=carpeta guarda las capturas; ESCALA=2, al doble de resolución)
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
// La portada en la base falsa (window.__PT): las reglas de carnet.sql, con nombres inventados (Mei es la de la tablet; Nami,
// Luz y Sol, sus compañeras del Top maid). Otras pruebas la sacan de aquí (const FALSO_PORTADA).
const FALSO_PORTADA = `(function(){ var R=window.__R, S=window.__S, M=window.__MIS;
  S.staff[0].name='Mei';
  var NOM=['Debut','Idol del local','Estrella','Superestrella','Leyenda'];
  var CAT=[['fondo','puntos','Puntos','gratis',0],['fondo','rayas','Rayas','gratis',0],['fondo','cuadros','Cuadros','gratis',0],['fondo','estrellas','Estrellas','nivel',3],
    ['fondo','sakura','Sakura','nivel',3],['fondo','olas','Olas','nivel',3],['fondo','tokio','Noche de Tokio','tokens',0],['fondo','atardecer','Atardecer','tokens',0],
    ['fondo','jardin','Jardín japonés','tokens',0],['fondo','neon','Neón','tokens',0],['fondo','navidad','Navidad','temporada',0,'navidad'],
    ['marco','noche','Azul noche','nivel',1],['marco','plata','Plata','nivel',2],['marco','oro','Oro','nivel',3],['marco','arcoiris','Arcoíris','nivel',4],['marco','dorado','Dorado que brilla','nivel',5],
    ['efecto','contorno','Contorno','nivel',3],['efecto','arcoiris','Arcoíris','nivel',4],['efecto','dorado','Dorado','nivel',5],
    ['accesorio','lazo','Lazo','tokens',0],['accesorio','flor','Flor','tokens',0],['accesorio','gafas','Gafas','tokens',0],['accesorio','bufanda','Bufanda','tokens',0],
    ['accesorio','audifonos','Audífonos','tokens',0],['accesorio','gorro_chef','Gorrito de chef','tokens',0],['accesorio','gorro_navidad','Gorro navideño','temporada',0,'navidad'],
    ['accesorio','corona','Corona de la Top maid','top',0],
    ['mascota','gato','Gato','tokens',0],['mascota','perrito','Perrito','tokens',0],['mascota','conejo','Conejo','tokens',0],['mascota','panda','Panda','tokens',0],
    ['mascota','pinguino','Pingüino','tokens',0],['mascota','zorro','Zorro','tokens',0]];
  var PIDE={color:0,cumple:0,frase:0,plato:0,estado:0,datos:0,fondo:0,marco:0,efecto:0,accesorio:0,mascota:0,avatar:1,tema:2,vitrina:2,titulo:3,celebracion:4,dorado:5};
  var PRECIO={'fondo:tokio':6,'fondo:atardecer':6,'fondo:jardin':6,'fondo:neon':6,'accesorio:lazo':3,'accesorio:flor':3,'accesorio:gafas':4,'accesorio:bufanda':4,
    'accesorio:audifonos':5,'accesorio:gorro_chef':5,'mascota:gato':15,'mascota:perrito':15,'mascota:conejo':15,'mascota:panda':15,'mascota:pinguino':15,'mascota:zorro':15};
  function base(id,nombre){ return {id:id,nombre:nombre+' Prueba',corto:nombre,color:null,avatar:null,tema:null,fondo:null,titulo:null,titulo_txt:null,vitrina:[],dorado:false,cumple_hoy:false,
    marco:null,efecto:null,mascota:null,accesorio:null,estado:null,datos:['mesas','estrellas','logros']}; }
  var P=window.__PT={nivel:3,xp:520,sinPortada:false,navidad:true,campeona:false,llamadas:[],compras:{},comprasLlamadas:0,corazonLlamadas:0,regaloLlamadas:0,visitas:0,
    corHoy:{},regHoy:0,tope:3,precioRegalo:2,
    corazones:{1:4,10:12,11:3,12:0},
    regalos:{1:[{id:91,sticker:'onigiri',at:'2026-12-20T20:10:00Z',de:'Nami'},{id:90,sticker:'estrella',at:'2026-12-19T18:00:00Z',de:'Luz'},{id:89,sticker:'boba',at:'2026-12-18T21:30:00Z',de:'Sol'}],
             10:[{id:80,sticker:'sakura',at:'2026-12-20T19:00:00Z',de:'Mei'},{id:79,sticker:'ramen',at:'2026-12-19T19:00:00Z',de:'Luz'}],11:[],12:[]},
    nivelDe:{10:4,11:2,12:1},xpDe:{10:1240,11:260,12:80},
    frases:{1:'¡Hoy vengo con todo!',10:'Lo dulce es lo mío',11:'Aprendiendo cada día',12:null},
    datosDe:{10:{mesas:312,estrellas:41,logros:22,dias:120,racha:6,plato:'Tonkotsu'},11:{mesas:96,estrellas:9,logros:7},12:{mesas:14,estrellas:2,logros:3}},
    vitrinaDe:{10:[{k:'log_38',nombre:'Ronda de ramen',rareza:'poco'},{k:'log_67',nombre:'Noche de ramen',rareza:'raro'},{k:'pin_estrella',nombre:'Pin estrella',rareza:null}],11:[],12:[]},
    c:{1:Object.assign(base(1,'Mei'),{color:'rosa',avatar:'ramen',tema:'clasico',fondo:'sakura',estado:'energia',vitrina:['log_1','log_38'],frase:'¡Hoy vengo con todo!',plato_id:null,plato:null,
         celebracion:null,cumple_dia:3,cumple_mes:6,estado_elegido:'energia',fondo_elegido:'sakura',accesorio_elegido:null}),
       10:Object.assign(base(10,'Nami'),{color:'celeste',avatar:'taiyaki',tema:'celeste',fondo:'tokio',marco:'arcoiris',efecto:'arcoiris',mascota:'conejo',accesorio:'lazo',estado:'top',
         datos:['mesas','racha','plato']}),
       11:Object.assign(base(11,'Luz'),{color:'miso',avatar:'boba',tema:'miso',fondo:'rayas',estado:'aprendiendo'}),
       12:Object.assign(base(12,'Sol'),{color:'noche'})}};
  function quien(a){ var e=S.staff.find(function(x){return x.id===a.p_emp}); if(!e||e.pin!==a.p_pin) throw {message:'PIN incorrecto. Vuelve a entrar.'}; return e; }
  function cat(t,k){ return CAT.find(function(x){return x[0]===t&&x[1]===k;}); }
  function nivelDe(id){ return id===1?P.nivel:(P.nivelDe[id]||0); }
  function falta(id,t,k,niv){ var x=cat(t,k); if(!x) return 'Esa opción no existe';
    if(x[3]==='gratis') return null; if(x[3]==='nivel') return niv==null||niv>=x[4]?null:'Se abre en el nivel '+x[4]+' ('+NOM[x[4]-1]+')';
    if(x[5]==='navidad'&&P.navidad) return null;
    if(x[3]==='tokens') return id!==1||P.compras[t+':'+k]?null:'Todavía no la tienes: se compra con tokens';
    if(x[3]==='top') return P.campeona&&id===1?null:'La corona es solo de la Top maid del mes';
    return 'Solo en Navidad'; }
  function vale(id,c){ var o=JSON.parse(JSON.stringify(c)); if(o.fondo&&falta(id,'fondo',o.fondo,null)) o.fondo=null; if(o.accesorio&&falta(id,'accesorio',o.accesorio,null)) o.accesorio=null;
    if(id===1){ o.fondo_elegido=c.fondo; o.accesorio_elegido=c.accesorio; } return o; }
  function publico(id){ var o=vale(id,P.c[id]); ['frase','plato_id','plato','celebracion','cumple_dia','cumple_mes','estado_elegido','fondo_elegido','accesorio_elegido'].forEach(function(k){ delete o[k]; }); return o; }
  function portada(id,duena){ var dv=id===1?{logros:3,dias:45,racha:2,plato:'Gyozas'}:P.datosDe[id]||{};
    return {datos_val:dv,corazones:P.corazones[id]||0,regalos:(P.regalos[id]||[]).slice(0,6).map(function(r){ var o={id:r.id,sticker:r.sticker,at:r.at}; if(duena) o.de=r.de; return o; }),
      regalos_total:(P.regalos[id]||[]).length,vitrina:id===1?P.c[1].vitrina.map(function(k){ return {k:k,nombre:{log_1:'Primer bocado',log_2:'Vende tu primer Hokage',log_38:'Ronda de ramen'}[k]||'Pin',rareza:k==='log_38'?'poco':'comun'}; }):P.vitrinaDe[id]||[]}; }
  function catalogo(){ return CAT.map(function(x){ return {tipo:x[0],clave:x[1],nombre:x[2],como:x[3],nivel:x[4],precio:x[3]==='tokens'?PRECIO[x[0]+':'+x[1]]:null,
    comprada:!!P.compras[x[0]+':'+x[1]],temporada:x[5]==='navidad'&&P.navidad,falta:falta(1,x[0],x[1],P.nivel)}; }); }
  R.pos_carnets=function(a){ var e=quien(a); var yo=vale(1,P.c[1]); if(!P.sinPortada) yo.portada=portada(1,true);
    return {fecha:'2026-12-21',todas:[10,11,12].map(publico).concat([publico(1)]),yo:yo}; };
  R.pos_carnet=function(a){ quien(a); return {nivel:P.nivel,xp:P.xp,niveles:[25,150,450,1000,2000],nombres:NOM,pide:PIDE,frase_max:40,con_titulos:false,titulos:[],pines:[],
    carnet:vale(1,P.c[1]),catalogo:catalogo(),temporadas:P.navidad?[{clave:'navidad',nombre:'Navidad',hasta:'2027-01-06'}]:[],campeona:P.campeona,saldo:M.puntos[1]||0,
    logros:[{k:'log_38',nombre:'Ronda de ramen',rareza:'poco'},{k:'log_2',nombre:'Vende tu primer Hokage',rareza:'comun'},{k:'log_1',nombre:'Primer bocado',rareza:'comun'}],
    portada:P.sinPortada?undefined:portada(1,true)}; };
  R.pos_carnet_guardar=function(a){ quien(a); var c=a.p_cambios||{}, y=P.c[1]; P.llamadas.push(JSON.parse(JSON.stringify(c)));
    Object.keys(c).forEach(function(k){ if(PIDE[k]==null) throw {message:'Eso no se cambia en el carnet'}; if(P.nivel<PIDE[k]) throw {message:'Se abre en el nivel '+PIDE[k]+' ('+NOM[PIDE[k]-1]+')'};
      if(['fondo','marco','efecto','accesorio','mascota'].indexOf(k)>=0&&c[k]){ var f=falta(1,k,c[k],P.nivel); if(f) throw {message:f}; }
      if(k==='frase'&&c[k]&&/(\\.com|https?:|@)/i.test(c[k])) throw {message:'Sin enlaces ni correos en la frase'}; });
    Object.keys(c).forEach(function(k){ var v=c[k];
      if(k==='cumple'){ y.cumple_dia=v?v.dia:null; y.cumple_mes=v?v.mes:null; }
      else if(k==='plato'){ y.plato_id=v; var d=window.__MENU.dishes.find(function(x){return x.id===v;}); y.plato=d?d.name:null; }
      else if(k==='estado'){ y.estado=v; y.estado_elegido=v; }
      else if(k==='datos'){ y.datos=v||['mesas','estrellas','logros']; }
      else y[k]=v; });
    return vale(1,y); };
  R.pos_portada=function(a){ quien(a); P.visitas++; var id=a.p_de; if(!P.c[id]) throw {message:'Esa portada no está'};
    return Object.assign(publico(id),{frase:id===1?P.c[1].frase:P.frases[id],nivel:nivelDe(id),xp:id===1?P.xp:P.xpDe[id],siguiente:[25,150,450,1000,2000][nivelDe(id)]||null,
      nivel_nombre:NOM[nivelDe(id)-1]||'',portada:portada(id,id===1),
      visita:{propia:id===1,corazon_hoy:!!P.corHoy[id],regalos_hoy:P.regHoy,tope:P.tope,precio:P.precioRegalo,saldo:M.puntos[1]||0}}); };
  R.pos_portada_comprar=function(a){ quien(a); P.comprasLlamadas++; var k=String(a.p_pieza||''), x=cat(k.split(':')[0],k.split(':')[1]);
    if(!x||x[3]!=='tokens') throw {message:'Eso no se compra con tokens'};
    if(P.compras[k]) return {ya:true,pieza:k,nombre:x[2],precio:0,saldo:M.puntos[1]||0,carnet:vale(1,P.c[1])};
    if(a.p_precio!=null&&a.p_precio!==PRECIO[k]) throw {message:'El precio cambió: ahora cuesta '+PRECIO[k]+' tokens'};
    if((M.puntos[1]||0)<PRECIO[k]) throw {message:'Te faltan '+(PRECIO[k]-(M.puntos[1]||0))+' tokens para '+x[2]};
    M.puntos[1]-=PRECIO[k]; P.compras[k]=true; P.c[1][x[0]]=x[1];
    return {ya:false,pieza:k,nombre:x[2],precio:PRECIO[k],saldo:M.puntos[1],carnet:vale(1,P.c[1])}; };
  R.pos_portada_corazon=function(a){ quien(a); P.corazonLlamadas++; var id=a.p_para; if(id===1) throw {message:'Tus corazones son para tus compañeras'};
    if(P.corHoy[id]) throw {message:'Hoy ya le diste tu corazón: mañana puedes darle otro'}; P.corHoy[id]=true; P.corazones[id]=(P.corazones[id]||0)+1; return {corazones:P.corazones[id]}; };
  R.pos_portada_regalo=function(a){ quien(a); P.regaloLlamadas++; var id=a.p_para; if(id===1) throw {message:'Tus regalos son para tus compañeras'};
    if(P.regHoy>=P.tope) throw {message:'Hoy ya diste '+P.tope+' regalos: mañana puedes dar más'};
    if((M.puntos[1]||0)<P.precioRegalo) throw {message:'Te faltan '+(P.precioRegalo-(M.puntos[1]||0))+' tokens para regalar'};
    M.puntos[1]-=P.precioRegalo; P.regHoy++; (P.regalos[id]=P.regalos[id]||[]).unshift({id:200+P.regHoy,sticker:a.p_sticker,at:new Date().toISOString(),de:'Mei'});
    return {id:200+P.regHoy,saldo:M.puntos[1],regalos_hoy:P.regHoy,tope:P.tope,regalos:(P.regalos[id]||[]).slice(0,6).map(function(r){ return {id:r.id,sticker:r.sticker,at:r.at}; })}; };
  // El Top maid con ids (mis_ranking los manda desde el 21/12) y el nivel de Mei
  var est0=R.mis_estado; R.mis_estado=function(a){ var e=est0(a);
    e.estrellas=Object.assign({},e.estrellas,{nivel:P.nivel,xp:P.xp,nombre:NOM[P.nivel-1]||'',siguiente:[25,150,450,1000,2000][P.nivel]||null,mesas:126,total:18});
    var nombres={Sakura:['Nami',10],Hana:['Luz',11],Yumi:['Sol',12]};
    e.ranking=e.ranking.map(function(x){ var n=nombres[x.nombre]; return n?Object.assign({},x,{nombre:n[0],id:n[1]}):Object.assign({},x,{id:x.yo?1:null}); });
    if(e.campeona) e.campeona=Object.assign({},e.campeona,{nombre:'Nami'});
    return e; };
  M.puntos[1]=24;
})();`;
const PORT = 8963, URL = "http://localhost:" + PORT;
const foto = async (p, n) => { if (CAP) await p.screenshot({ path: path.join(CAP, n) }); };

async function entra(b, w, h, antes) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: Math.min(w, h) < 600, deviceScaleFactor: Number(process.env.ESCALA) || 1 });
  const p = await ctx.newPage();
  const err = []; p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept());
  await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + FALSO + "\n" + FALSO_MIS + "\n" + FALSO_PORTADA + "\n" + (antes || "") }));
  await p.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  await p.goto(URL + "/pos.html"); await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
  for (const c of "1111") await p.click(`#pad [data-k="${c}"]`);
  await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(400);
  if (await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
  if (await p.waitForSelector('#shibuDlg[open][data-modo="saludo"]', { timeout: 6000 }).then(() => true, () => false)) { await p.click("#shibuOk"); await p.waitForTimeout(300); }
  return { ctx, p, err };
}
async function perfil(p) {
  await p.evaluate(() => { const d = document.getElementById("shibuDlg"); if (d.open) document.getElementById("shibuOk").click(); });
  await p.evaluate(() => carnetPide(true)); await p.waitForTimeout(200);
  await p.evaluate(() => shibuPerfil("hoy")); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(600);
  await p.evaluate(() => document.fonts.ready);
}
const sinDesborde = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
// Las cajas de lo que no se puede encimar (dentro de la portada, y «Cerrar» y las secciones)
const cajas = (p, sels) => p.evaluate((sels) => sels.map((s) => { const e = document.querySelector(s); if (!e) return null;
  const cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden") return null; const r = e.getBoundingClientRect();
  return r.width && r.height ? { s, x: r.left, y: r.top, r: r.right, b: r.bottom } : null; }).filter(Boolean), sels);
function encimados(l) {
  const out = [];
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const a = l[i], c = l[j];
    if (a.x < c.r - 1 && c.x < a.r - 1 && a.y < c.b - 1 && c.y < a.b - 1) out.push(a.s + " ↔ " + c.s);
  }
  return out;
}
const SIN_EMOJI = (p, sel) => p.evaluate((sel) => { const t = [...document.querySelectorAll(sel)].map((e) => e.textContent).join(" "); return !/\p{Extended_Pictographic}/u.test(t); }, sel);

(async () => {
  await new Promise((r) => srv.listen(PORT, r));
  const b = await chromium.launch();
  try {
    // ---------------------------------------------------------------- 0) Una base sin la portada: el carnet de siempre
    {
      const { ctx, p, err } = await entra(b, 601, 962, "window.__PT.sinPortada = true;");
      await perfil(p);
      ok(!(await p.isVisible("#perfilLado .pt-portada")) && await p.isVisible("#perfilLado .carnet .carnet-nombre"), "sin la portada en la base: el carnet de siempre");
      ok(!err.length, "sin errores de la página (sin portada)" + (err.length ? ": " + err.join(" | ") : ""));
      await ctx.close();
    }
    // ---------------------------------------------------------------- 1) Su portada en los tres tamaños, sin nada encimado
    const PIEZAS = ["#perfilClose", "#perfilLado .pt-editar", "#perfilLado .pt-nombre", "#perfilLado .pt-estado", "#perfilLado .pt-nivel", "#perfilLado .pt-marco",
                    "#perfilLado .pt-mascota", "#perfilLado .pt-globo", "#perfilLado .pt-datos", "#perfilLado .pt-vitrina", "#perfilLado .pt-social", "#perfilLado .hub-nav"];
    for (const [w, h, n] of [[601, 962, "tablet"], [390, 844, "telefono"], [962, 601, "caja"]]) {
      const { ctx, p, err } = await entra(b, w, h, "window.__PT.c[1].mascota = 'gato'; window.__PT.compras['mascota:gato'] = true;");
      await perfil(p);
      const v = await p.evaluate(() => {
        const q = (s) => document.querySelector("#perfilLado " + s), vis = (s) => { const e = q(s); return !!e && getComputedStyle(e).display !== "none" && e.getBoundingClientRect().height > 0; };
        return { portada: vis(".pt-portada"), banner: !!q(".pt-banner.pt-fondo-sakura"), marco: !!q(".pt-marco.pt-m-oro"), ava: !!q(".pt-cara svg"),
          nombre: (q(".pt-nombre") || {}).textContent, nv: (q(".pt-nv") || {}).textContent, tok: (q(".pt-tok b") || {}).textContent, mascota: vis(".pt-mascota"),
          globo: vis(".pt-globo") ? q(".pt-globo").textContent : null, estado: vis(".pt-estado") ? q(".pt-estado").textContent : null,
          datos: [...document.querySelectorAll("#perfilLado .pt-dato")].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.textContent),
          vitrina: [...document.querySelectorAll("#perfilLado .pt-med")].filter((e) => e.getBoundingClientRect().height > 0).length,
          corazones: (q(".pt-corazones b") || {}).textContent, editar: vis(".pt-editar"),
          clase: document.getElementById("perfilDlg").classList.contains("con-portada") };
      });
      ok(v.portada && v.clase && v.banner && v.marco && v.ava && v.nombre === "Mei" && /Nv 3/.test(v.nv) && v.tok === "24" && v.mascota && v.corazones === "4",
        n + ": su portada: el fondo (sakura), su avatar en el marco de oro (nivel 3), su nombre, el nivel, sus tokens, su mascota y sus corazones (" + JSON.stringify(v) + ")");
      if (n !== "caja") {
        ok(v.globo === "¡Hoy vengo con todo!" && v.estado === "Con energía" && v.datos.length === 3 && /126/.test(v.datos[0]) && /18/.test(v.datos[1]) && /3/.test(v.datos[2])
           && v.vitrina === 2 && v.editar, n + ": su frase en el globo, su estado del día, sus 3 datos (mesas, estrellas y logros), la vitrina y «Personalizar»");
        const enc = encimados(await cajas(p, PIEZAS));
        ok(!enc.length, n + ": nada encimado en la portada ni con «Cerrar»" + (enc.length ? " (" + enc.join("; ") + ")" : ""));
      } else {
        // La caja acostada: la barra angosta de siempre, con la portada chica; todas las secciones a la vista, sin bajar
        const r = await p.evaluate(() => { const l = document.getElementById("perfilLado"), nav = l.querySelector(".hub-nav"), c = document.getElementById("perfilClose").getBoundingClientRect();
          const ult = [...nav.querySelectorAll(".hub-tab")].pop().getBoundingClientRect();
          return { ancho: l.getBoundingClientRect().width, baja: l.scrollHeight - l.clientHeight, ult: ult.bottom, cerrar: c.top, alto: innerHeight }; });
        ok(r.ancho <= 101 && r.baja <= 1 && r.ult <= r.alto - 4, "caja: la portada chica en la barra angosta (" + Math.round(r.ancho) + " px), sin bajar, con todas las secciones a la vista (" + JSON.stringify(r) + ")");
        const enc = encimados(await cajas(p, ["#perfilClose", "#perfilLado .pt-marco", "#perfilLado .pt-nombre", "#perfilLado .pt-nivel", "#perfilLado .pt-social", "#perfilLado .hub-nav"]));
        ok(!enc.length, "caja: nada encimado" + (enc.length ? " (" + enc.join("; ") + ")" : ""));
      }
      ok(await sinDesborde(p), n + ": nada se sale de la pantalla");
      ok(await SIN_EMOJI(p, "#perfilLado .pt-portada"), n + ": la portada no lleva emojis (solo dibujos)");
      if (n === "telefono") {
        const t = await p.evaluate(() => { const nav = document.querySelector("#perfilLado .hub-nav").getBoundingClientRect(), hoy = document.querySelector("#perfilBody .mis-card, #perfilBody .hub-cab");
          return { nav: nav.bottom, alto: innerHeight, hoy: hoy ? hoy.getBoundingClientRect().top : 9999, baja: document.scrollingElement.scrollTop }; });
        ok(t.nav < t.alto && t.hoy < t.alto - 80 && t.baja === 0, "teléfono: las secciones y «Hoy» se ven sin bajar (" + JSON.stringify(t) + ")");
      }
      if (n === "tablet") {
        const t = await p.evaluate(() => ({ nav: document.querySelector("#perfilLado .hub-nav").getBoundingClientRect().bottom, card: (document.querySelector("#perfilBody .mis-card") || { getBoundingClientRect: () => ({ top: 9999 }) }).getBoundingClientRect().top }));
        ok(t.nav < 420 && t.card < 560, "tablet de pie: la portada grande deja las misiones de «Hoy» a la vista (" + JSON.stringify(t) + ")");
      }
      await foto(p, "1-" + n + "-portada.png");
      if (n === "caja") {
        // Con la portada, las secciones de siempre siguen entrando sin bajar (Edgar, 14/12; menos «Mis ventas» y «Logros»)
        const bajan = [];
        for (const t of ["hoy", "top", "tienda"]) {
          await p.evaluate((t) => document.querySelector('#perfilLado [data-hub="' + t + '"]').click(), t); await p.waitForTimeout(600);
          const m = await p.evaluate(() => { const b = document.getElementById("perfilBody"), out = [];
            [b].concat([...b.querySelectorAll("*")]).forEach((el) => { const cs = getComputedStyle(el); if (cs.display === "none") return;
              if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) out.push((el.id || el.className) + ": " + el.scrollHeight + " en " + el.clientHeight); });
            return out; });
          if (m.length) bajan.push(t + " (" + m.join("; ") + ")");
        }
        ok(!bajan.length, "caja: con la portada, Hoy, el Top maid y la expendedora entran sin bajar" + (bajan.length ? ": " + bajan.join(" | ") : ""));
        await p.evaluate(() => document.querySelector('#perfilLado [data-hub="hoy"]').click()); await p.waitForTimeout(400);
        // Tocar la portada chica la abre en grande, entera y sin bajar
        await p.click("#perfilLado .pt-portada"); await p.waitForSelector('#portadaDlg[open][data-modo="mia"]'); await p.waitForTimeout(400);
        const g = await p.evaluate(() => { const d = document.getElementById("portadaDlg"), c = d.querySelector(".pt-dlg-cuerpo"), r = d.getBoundingClientRect();
          return { baja: c.scrollHeight - c.clientHeight, top: r.top, bottom: r.bottom, alto: innerHeight, globo: !!d.querySelector(".pt-globo"), datos: d.querySelectorAll(".pt-dato").length,
                   personalizar: !!d.querySelector(".pt-acciones [data-carnet-abrir]") }; });
        ok(g.baja <= 1 && g.top >= 0 && g.bottom <= g.alto && g.globo && g.datos === 3 && g.personalizar, "caja: tocar la portada chica la abre en grande, con todo y sin bajar (" + JSON.stringify(g) + ")");
        await foto(p, "1-caja-portada-grande.png");
        await p.click('#portadaDlg .pt-acciones [data-carnet-abrir]'); await p.waitForSelector("#perfilBody .pt-editor"); await p.waitForTimeout(300);
        ok(!(await p.isVisible("#portadaDlg")) && await p.isVisible("#perfilBody .pt-editor"), "caja: «Personalizar» desde la portada grande");
      }
      ok(!err.length, n + ": sin errores de la página" + (err.length ? ": " + err.join(" | ") : ""));
      await ctx.close();
    }
    // ---------------------------------------------------------------- 2) «Personalizar»: candados, precios y una compra (tablet de pie)
    {
      const { ctx, p, err } = await entra(b, 601, 962);
      await perfil(p);
      await p.click("#perfilLado .pt-editar"); await p.waitForSelector("#perfilBody .pt-editor"); await p.waitForTimeout(300);
      const fondos = await p.evaluate(() => [...document.querySelectorAll('#perfilBody [data-pt-k="fondo"]')].map((b) => [b.dataset.ptV, b.className.replace("pt-opc", "").trim(), (b.querySelector(".pt-chip") || {}).textContent || ""]));
      const f = (k) => fondos.find((x) => x[0] === k) || [];
      ok(f("puntos")[1] === "" && f("sakura")[1] === "on" && /^6$/.test(f("tokio")[2]) && /a-comprar/.test(f("tokio")[1]) && /^Gratis$/.test(f("navidad")[2]) && /Navidad es gratis hasta el 6 de enero/.test(await p.textContent("#perfilBody .pt-sec")),
        "fondos: los básicos y los de nivel 3 abiertos (sakura puesto), los especiales con su precio (6) y Navidad gratis hasta el 6 de enero (" + JSON.stringify(fondos) + ")");
      const marcos = await p.evaluate(() => [...document.querySelectorAll('#perfilBody [data-pt-k="marco"]')].map((b) => [b.dataset.ptV, b.classList.contains("cerrada"), (b.querySelector(".pt-chip") || {}).textContent || ""]));
      ok(JSON.stringify(marcos.map((x) => x[1])) === JSON.stringify([false, false, false, false, true, true]) && marcos[4][2] === "Nv 4" && marcos[5][2] === "Nv 5",
        "marcos: hasta el de oro abiertos (nivel 3); arcoíris y dorado con candado (" + JSON.stringify(marcos) + ")");
      await foto(p, "2-personalizar-fondo-y-marco.png");
      await p.click('#perfilBody [data-pt-k="marco"][data-pt-v="arcoiris"]'); await p.waitForTimeout(300);
      ok(/nivel 4 \(Superestrella\): te faltan 480 XP/.test(await p.textContent("#toast")), "tocar lo que tiene candado dice el nivel y la experiencia que faltan");
      await p.click('#perfilBody [data-pt-k="fondo"][data-pt-v="cuadros"]'); await p.waitForTimeout(400);
      ok(JSON.stringify(await p.evaluate(() => window.__PT.llamadas)) === JSON.stringify([{ fondo: "cuadros" }]) && await p.isVisible("#perfilLado .pt-banner.pt-fondo-cuadros"),
        "un fondo gratis se pone al tocarlo y la portada cambia enseguida");
      // Comprar la Noche de Tokio: la confirmación con el precio y lo que le queda; dos toques cobran una vez
      await p.click('#perfilBody [data-pt-k="fondo"][data-pt-v="tokio"]'); await p.waitForSelector('#portadaDlg[open][data-modo="compra"]'); await p.waitForTimeout(300);
      const conf = await p.evaluate(() => ({ tit: document.querySelector("#portadaDlg h2").textContent, precio: document.querySelector("#portadaDlg .pt-compra-precio").textContent,
        txt: document.querySelector("#portadaDlg .pt-compra-txt").textContent, btn: document.querySelector("#portadaDlg [data-pt-comprar]").textContent }));
      ok(conf.tit === "Comprar «Noche de Tokio»" && /6 tokens/.test(conf.precio) && /Tienes 24 tokens: te quedan 18 tokens/.test(conf.txt) && conf.btn === "Comprar por 6 tokens",
        "la compra pide confirmar con el precio y lo que le queda (" + JSON.stringify(conf) + ")");
      await foto(p, "3-confirmar-compra.png");
      await p.evaluate(() => { const x = document.querySelector("#portadaDlg [data-pt-comprar]"); x.click(); x.click(); });
      await p.waitForTimeout(700);
      const tras = await p.evaluate(() => ({ llamadas: window.__PT.comprasLlamadas, tok: document.querySelector("#perfilLado .pt-tok b").textContent, fondo: !!document.querySelector("#perfilLado .pt-banner.pt-fondo-tokio"),
        chip: (document.querySelector('#perfilBody [data-pt-k="fondo"][data-pt-v="tokio"] .pt-chip') || {}).textContent, abierta: document.getElementById("portadaDlg").open, toast: document.getElementById("toast").textContent }));
      ok(tras.llamadas === 1 && tras.tok === "18" && tras.fondo && /Tuya/.test(tras.chip) && !tras.abierta && /ya es tuyo/.test(tras.toast),
        "compra una vez (con dos toques), le quedan 18 tokens, se pone en su portada y dice «Tuya» (" + JSON.stringify(tras) + ")");
      // Sin tokens suficientes no deja comprar
      await p.click('#perfilBody [data-pt-sub="mascota"]'); await p.waitForTimeout(250);
      ok(/15/.test(await p.textContent('#perfilBody [data-pt-k="mascota"][data-pt-v="zorro"] .pt-chip')), "las mascotas cuestan 15 tokens");
      await p.evaluate(() => { window.__MIS.puntos[1] = 9; CARNET.det.saldo = 9; });
      await p.click('#perfilBody [data-pt-k="mascota"][data-pt-v="zorro"]'); await p.waitForSelector('#portadaDlg[open][data-modo="compra"]'); await p.waitForTimeout(250);
      ok(await p.isDisabled("#portadaDlg [data-pt-comprar]") && /te faltan 6 tokens/.test(await p.textContent("#portadaDlg .pt-compra-txt")), "sin tokens suficientes no deja comprar y dice cuántos faltan");
      await p.click("#portadaDlg .pt-acciones [data-pt-cerrar]"); await p.waitForTimeout(200);
      // Navidad: el gorro navideño, gratis mientras dura
      await p.click('#perfilBody [data-pt-sub="avatar"]'); await p.waitForTimeout(250);
      const accs = await p.evaluate(() => [...document.querySelectorAll('#perfilBody [data-pt-k="accesorio"]')].map((b) => [b.dataset.ptV, (b.querySelector(".pt-chip") || {}).textContent || ""]));
      ok(accs.some((x) => x[0] === "lazo" && x[1] === "3") && accs.some((x) => x[0] === "gorro_chef" && x[1] === "5") && accs.some((x) => x[0] === "gorro_navidad" && x[1] === "Gratis")
         && !accs.some((x) => x[0] === "corona"), "accesorios: con su precio (3 a 5), el gorro navideño gratis y sin corona (no es la Top maid) (" + JSON.stringify(accs) + ")");
      await p.click('#perfilBody [data-pt-k="accesorio"][data-pt-v="gorro_navidad"]'); await p.waitForTimeout(400);
      ok(await p.isVisible("#perfilLado .pt-acc.pt-acc-gorro_navidad"), "se pone el gorro navideño y sale sobre su avatar");
      await foto(p, "4-personalizar-avatar-navidad.png");
      // Su estado y sus 3 datos
      await p.click('#perfilBody [data-pt-sub="datos"]'); await p.waitForTimeout(250);
      await p.click('#perfilBody [data-pt-dato="racha"]'); await p.waitForTimeout(250);
      ok(/Son 3 datos/.test(await p.textContent("#toast")), "los datos son 3: el cuarto pide quitar uno");
      await p.click('#perfilBody [data-pt-dato="estrellas"]'); await p.waitForTimeout(300);
      await p.click('#perfilBody [data-pt-dato="racha"]'); await p.waitForTimeout(400);
      const dts = await p.evaluate(() => ({ base: window.__PT.c[1].datos, llamadas: window.__PT.llamadas.slice(-3), txt: document.querySelector("#perfilLado .pt-datos").textContent }));
      ok(JSON.stringify(dts.base) === JSON.stringify(["mesas", "logros", "racha"]) && /2\s*días? de racha/.test(dts.txt), "cambia sus datos: mesas, logros y su racha (" + JSON.stringify(dts) + ")");
      await p.click('#perfilBody [data-pt-sub="sobre"]'); await p.waitForTimeout(250);
      await p.click('#perfilBody [data-pt-k="estado"][data-pt-v="feliz"]'); await p.waitForTimeout(400);
      ok((await p.textContent("#perfilLado .pt-estado")) === "Feliz", "su estado del día");
      ok(await sinDesborde(p), "«Personalizar» no se sale de la pantalla");
      ok(await SIN_EMOJI(p, "#perfilBody .pt-editor, #perfilLado .pt-portada"), "«Personalizar» no lleva emojis");
      ok(!err.length, "«Personalizar»: sin errores de la página" + (err.length ? ": " + err.join(" | ") : ""));
      await ctx.close();
    }
    // ---------------------------------------------------------------- 3) La portada de una compañera desde el Top maid: corazón y regalo
    for (const [w, h, n] of [[601, 962, "tablet"], [962, 601, "caja"], [390, 844, "telefono"]]) {
      const { ctx, p, err } = await entra(b, w, h);
      await perfil(p);
      await p.click('#perfilLado [data-hub="top"]'); await p.waitForTimeout(500);
      const filas = await p.evaluate(() => [...document.querySelectorAll("#perfilBody .tp-fila [data-pt-ver]")].map((x) => [x.dataset.ptVer, x.textContent.replace(/\s+/g, " ").trim()]));
      ok(filas.length === 4 && filas[0][0] === "10" && /NAMI/.test(filas[0][1]) && await p.isVisible("#perfilBody .pt-pista"),
        n + ": en el Top maid cada nombre abre su portada (podio y lista) y lo dice (" + JSON.stringify(filas) + ")");
      await p.click('#perfilBody [data-pt-ver="10"]'); await p.waitForSelector('#portadaDlg[open][data-modo="visita"] .pt-portada'); await p.waitForTimeout(400);
      const vi = await p.evaluate(() => { const d = document.getElementById("portadaDlg"), c = d.querySelector(".pt-dlg-cuerpo"), r = d.getBoundingClientRect(), q = (s) => d.querySelector(s);
        return { nombre: q(".pt-nombre").textContent, efecto: !!q(".pt-nombre.pt-ef-arcoiris"), marco: !!q(".pt-marco.pt-m-arcoiris"), lazo: !!q(".pt-acc-lazo"), conejo: !!q(".pt-mascota"),
          globo: (q(".pt-globo") || {}).textContent, datos: [...d.querySelectorAll(".pt-dato")].map((x) => x.textContent), vitrina: [...d.querySelectorAll(".pt-med-caja small")].map((x) => x.textContent),
          tok: !!q(".pt-tok"), corazones: q(".pt-corazones b").textContent, editar: !!q(".pt-editar"), baja: c.scrollHeight - c.clientHeight, top: r.top, bottom: r.bottom, alto: innerHeight }; });
      ok(vi.nombre === "Nami" && vi.efecto && vi.marco && vi.lazo && vi.conejo && vi.globo === "Lo dulce es lo mío" && vi.datos.length === 3 && /312/.test(vi.datos[0]) && /6/.test(vi.datos[1])
         && /Tonkotsu/.test(vi.datos[2]) && vi.vitrina.length === 3 && !vi.tok && !vi.editar && vi.corazones === "12",
        n + ": su portada, solo para mirar: su nombre arcoíris, su marco, su lazo, su conejo, su frase, sus datos, su vitrina y sus corazones (sin sus tokens) (" + JSON.stringify(vi) + ")");
      ok(vi.top >= 0 && vi.bottom <= vi.alto + 1 && (n === "telefono" || vi.baja <= 1), n + ": la ventana entra en la pantalla" + (n === "telefono" ? "" : " sin bajar") + " (" + JSON.stringify(vi) + ")");
      if (n === "tablet") await foto(p, "5-visita-nami.png");
      // El corazón: uno al día
      await p.click("#portadaDlg [data-pt-corazon]"); await p.waitForTimeout(500);
      const co = await p.evaluate(() => ({ n: document.querySelector("#portadaDlg .pt-corazones b").textContent, dis: document.querySelector("#portadaDlg [data-pt-corazon]").disabled,
        txt: document.querySelector("#portadaDlg [data-pt-corazon]").textContent, llamadas: window.__PT.corazonLlamadas, toast: document.getElementById("toast").textContent }));
      ok(co.n === "13" && co.dis && /Hoy ya le diste tu corazón/.test(co.txt) && co.llamadas === 1 && /Le dejaste tu corazón a Nami/.test(co.toast),
        n + ": le deja un corazón (uno al día) (" + JSON.stringify(co) + ")");
      // El regalo: elige un sticker y lo regala por 2 tokens
      await p.click("#portadaDlg [data-pt-regalar]"); await p.waitForSelector("#portadaDlg .pt-stickers"); await p.waitForTimeout(200);
      ok(await p.locator("#portadaDlg [data-pt-sticker]").count() === 8 && await p.isDisabled("#portadaDlg [data-pt-regalar-si]"), n + ": 8 stickers para elegir");
      await p.click('#portadaDlg [data-pt-sticker="onigiri"]'); await p.waitForTimeout(150);
      ok((await p.textContent("#portadaDlg [data-pt-regalar-si]")) === "Regalar onigiri por 2 tokens", n + ": el botón dice qué regala y cuánto cuesta");
      if (n === "tablet") await foto(p, "6-regalar-sticker.png");
      await p.click("#portadaDlg [data-pt-regalar-si]"); await p.waitForTimeout(500);
      const rg = await p.evaluate(() => ({ llamadas: window.__PT.regaloLlamadas, saldo: window.__MIS.puntos[1], primero: (document.querySelector("#portadaDlg .pt-regalos .pt-sticker") || {}).innerHTML || "",
        toast: document.getElementById("toast").textContent, chip: (document.querySelector("#btnShibu") || {}).textContent || "", nota: (document.querySelector("#portadaDlg .pt-dar-regalo") || {}).textContent }));
      ok(rg.llamadas === 1 && rg.saldo === 22 && /Le regalaste un onigiri a Nami \(2 tokens\)/.test(rg.toast) && /M24 7c3 0 17 23/.test(rg.primero),
        n + ": le regala un onigiri: cuesta 2 tokens y sale primero en sus regalos (" + JSON.stringify(rg).slice(0, 300) + ")");
      if (n === "tablet") await foto(p, "7-visita-tras-regalo.png");
      ok(await SIN_EMOJI(p, "#portadaDlg"), n + ": la visita no lleva emojis");
      await p.click("#portadaDlg .pt-dlg-cerrar"); await p.waitForTimeout(200);
      ok(!err.length, n + ": visita sin errores de la página" + (err.length ? ": " + err.join(" | ") : ""));
      await ctx.close();
    }
    // ---------------------------------------------------------------- 4) Su mascota salta cuando cumple una misión
    {
      const { ctx, p, err } = await entra(b, 601, 962, "window.__PT.c[1].mascota = 'panda'; window.__PT.compras['mascota:panda'] = true;");
      await perfil(p);
      ok(await p.isVisible("#perfilLado .pt-mascota") && !(await p.isVisible("#perfilLado .pt-mascota.salta")), "su panda la acompaña (quieto)");
      // (la celebración espera a que se cierre Mi perfil, como siempre)
      await p.evaluate(() => { document.getElementById("perfilDlg").close();
        window.__MIS.nuevos[1] = [{ id: 77, nivel: 1, slot: 1, texto: "Vende 3 postres", puntos: 1, comodin: 0, origen: "diaria" }];
        window.__MIS.misiones[0].hecha = true; window.__MIS.puntos[1] += 1; shibuPoll(false); });
      await p.waitForSelector('#shibuDlg[open][data-modo="fiesta"]', { timeout: 8000 }); await p.waitForTimeout(400);
      ok(await p.isVisible("#shibuBody .pt-fiesta-mascota.salta"), "al cumplir la misión, su mascota salta en la celebración");
      await foto(p, "8-mascota-celebracion.png");
      await p.click("#shibuOk"); await p.waitForTimeout(2600);
      await p.evaluate(() => shibuPerfil("hoy")); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(300);
      ok(await p.evaluate(() => !!document.querySelector("#perfilLado .pt-mascota.salta")), "y al abrir Mi perfil vuelve a saltar en su portada");
      await foto(p, "9-mascota-salta-portada.png");
      await p.waitForTimeout(2500);
      await p.evaluate(() => { HUB.firmaLado = ""; shibuHubLado(); });
      ok(await p.evaluate(() => !document.querySelector("#perfilLado .pt-mascota.salta")), "una sola vez: después se queda quieta");
      ok(!err.length, "la mascota: sin errores de la página" + (err.length ? ": " + err.join(" | ") : ""));
      await ctx.close();
    }
  } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.stack || e)); }
  await b.close(); srv.close();
  console.log(fallos ? fallos + " FALLARON" : "PASARON todas las pruebas de la portada de idol");
  process.exit(fallos ? 1 : 0);
})();
