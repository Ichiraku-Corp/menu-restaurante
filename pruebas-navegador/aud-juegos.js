// Arreglos de la economía de los juegos en la tablet y en Gestión (auditoría del 30/11, decisiones de Edgar del 1/12), en la
// Fire acostada (962×601) y Gestión (1280×800), con el Supabase falso y las funciones falsas de recorrido-shibu.js:
//  E3  la máquina y el carnet avisan que los regalos de su nivel piden 30 días trabajados (y cuántos lleva)
//  E11 los niveles (desde la Parte 8, por experiencia: 25, 150, 450, 1000 y 2000) y el sorteo de cartas de su nivel o del siguiente
//  E4  Gestión › Clientes lista aparte los clientes nuevos con el mismo teléfono creados el mismo día (no se unen)
//  E5  «Vende más que ayer» sin ventas de antes para comparar: «Hoy no cuenta», sin barra
//  E6  el Top maid dice que cuentan las misiones del día (no las extra de las cartas)
//  E7  con empate, las empatadas van juntas en su escalón con «2.ª (empate)» y la siguiente queda 3.ª
//  E9  las misiones de cobrar de la cajera (25, 35 y 45 cuentas)
//  E15 la cajera ve en el Top maid que ella no entra
//  E10 la máquina dice que juntas las cartas no pasan de ×3 (y el botón MANTÉN sigue a la vista)
//  E12 una jugada sin respuesta se suelta a tiempo y dice si llegó (si se cobró su punto); cerrar la ventana también la suelta
//  E13 la Foto de equipo pide pasar la meta del día por 10 %
// Uso: node pruebas-navegador/aud-juegos.js
//   CAPTURA=carpeta guarda las capturas <ID>-despues.png; con MODO=antes y RAIZ=otra/copia (la de producción) solo guarda
//   <ID>-antes.png con lo que esa copia muestra (lo que mandaba la base de antes), sin revisar nada.
"use strict";
const fs=require("fs"),path=require("path"),http=require("http"),{chromium}=require("playwright");
const ROOT=process.env.RAIZ?path.resolve(process.env.RAIZ):path.join(__dirname,"..");
const ANTES=process.env.MODO==="antes",CAP=process.env.CAPTURA||"";if(CAP)fs.mkdirSync(CAP,{recursive:true});
let fallos=0;function ok(c,m){if(ANTES)return;if(c)console.log("ok: "+m);else{fallos++;console.log("FALLÓ: "+m);}}
const T={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2"};
const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split("?")[0]));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
const FALSO_MIS=(fs.readFileSync(path.join(__dirname,"recorrido-shibu.js"),"utf8").match(/const FALSO_MIS=`([\s\S]*?)`;\n/)||[])[1];
if(!FALSO_MIS){console.log("FALLÓ: no encontré las funciones falsas de recorrido-shibu.js");process.exit(1);}
const FALSO=fs.readFileSync(path.join(__dirname,"supabase-falso.js"),"utf8"),GFALSO=fs.readFileSync(path.join(__dirname,"gestion-falso.js"),"utf8");
const menu=fs.readFileSync(path.join(ROOT,"data/menu.json"),"utf8");
// Lo que manda la base en cada escena (window.__AJ) reemplaza lo de mis_estado; «antes» es lo que mandaba la base de producción
const EXTRA=`(function(){ var R=window.__R, orig=R.mis_estado;
  R.mis_estado=function(a){ var r=orig(a), o=window.__AJ||{}; Object.keys(o).forEach(function(k){ r[k]=o[k]; }); return r; };
})();`;
const PORT=8931,URL="http://localhost:"+PORT;
const foto=async(p,id)=>{if(CAP)await p.screenshot({path:path.join(CAP,id+(ANTES?"-antes":"-despues")+".png")});};
const NIV=ANTES?[5,15,30,60,100]:[25,150,450,1000,2000],NOMBRES=["Debut","Idol del local","Estrella","Superestrella","Leyenda"];
const MEJORAS={bronce:1,nombre:1,ventana:2,plata:3,oro:4,canje:4,gratis:4,animado:5,llavero:5,corona:5,premium:2};
// (Parte 8) el primer número es la experiencia: el nivel y lo que falta salen de ella; «total» y «mes», las estrellas
function est(total,mes,nivel,extra){const sig=NIV.find(v=>v>total);return Object.assign({total:total,mes:mes,xp:total,xp_mes:mes,nivel:nivel,nombre:nivel?NOMBRES[nivel-1]:"",
  siguiente:sig||null,siguiente_nombre:sig?NOMBRES[nivel]:null,falta:sig?Math.max(1,sig-total):null,niveles:NIV,nombres:NOMBRES},extra||{});}
function com(extra){return Object.assign({reglas:{activos:2,semana:3,suman:true,duelo_hasta:18},vitrina:3,semana:0,ocupados:0,activos:[],insignias:[],avisos:[],mapa:null,
  bandera:null,duelos:[],hora_feliz:0,companeras:[{id:2,nombre:"Nami",anota:true},{id:3,nombre:"Luz",anota:true}],catalogo:[]},extra||{});}
const CARTA={
  taza:{id:2,nombre:"Taza de Shibu",texto:"Duplica los tokens de tus misiones de hoy",icono:"☕",efecto:"x2_hoy",nivel:0,puntos:3,dias:1,bloqueo:null,elige:null},
  campana:{id:3,nombre:"Campana de cocina",texto:"Triplica los tokens de la próxima misión que cumplas",icono:"🛎️",efecto:"x3_proxima",nivel:0,puntos:4,dias:null,bloqueo:null,elige:null},
  galleta:{id:10,nombre:"Galleta de la fortuna",texto:"Te da una misión extra hoy, con premio sorpresa de 1 a 5 tokens",icono:"🥠",efecto:"sorpresa",nivel:0,puntos:3,dias:null,bloqueo:null,elige:null},
  libreta:{id:7,nombre:"Libreta de pedidos",texto:"Una misión fácil más cada día (1 token)",icono:"🗒️",efecto:"extra_facil",nivel:1,puntos:2,dias:3,bloqueo:"nivel",elige:null},
  diadema:{id:1,nombre:"Diadema dorada",texto:"Duplica los tokens de tus misiones",icono:"👑",efecto:"x2_todo",nivel:3,puntos:20,dias:7,bloqueo:"nivel",elige:null},
  pin:{id:30,nombre:"Pin de honor",texto:"Una insignia para siempre en tu carnet: estrella, ramen o taiyaki",icono:"📍",efecto:"insignia",nivel:4,puntos:12,dias:null,bloqueo:"nivel",elige:"insignia"},
  foto:{id:21,nombre:"Foto de equipo",texto:ANTES?"Si hoy el local llega a la meta, todas las maids ganan +1 token (la compra una, ganan todas)":
    "Si hoy el local pasa la meta del día por 10 %, todas las maids ganan +1 token (la compra una, ganan todas)",icono:"📸",efecto:"bandera",nivel:0,puntos:1,dias:1,bloqueo:null,elige:null}};
const MIS_MESERA=[{nivel:1,slot:1,texto:"Vende 3 postres",puntos:1,tipo:"unidades",actual:1,meta:3,hecha:false},
  {nivel:2,slot:2,texto:"Comanda promedio de $20 o más (mínimo 8 comandas)",puntos:2,tipo:"promedio",actual:14.5,meta:20,hecha:false},
  {nivel:3,slot:3,texto:"Cierra 3 comandas de $50 o más",puntos:3,tipo:"comandas",actual:1,meta:3,hecha:false},
  {nivel:0,slot:0,extra:true,texto:"Vende 3 artículos de la tienda del menú",puntos:1,tipo:"unidades",actual:0,meta:3,hecha:false}];

async function tablet(b,aj,w,h){
  const ctx=await b.newContext({viewport:{width:w||962,height:h||601},hasTouch:true,deviceScaleFactor:1});const p=await ctx.newPage();
  const err=[];p.on("pageerror",e=>err.push(e.message));p.on("dialog",d=>d.accept());
  await p.route("**/vendor/supabase-js-*/supabase.js",r=>r.fulfill({contentType:"application/javascript",body:"window.__MENU="+menu+";"+FALSO+"\n"+FALSO_MIS+"\n"+EXTRA}));
  await p.addInitScript(a=>{window.__AJ=a;},aj||{});
  await p.goto(URL+"/pos.html");await p.fill("#devEmail","a@b.c");await p.fill("#devPass","x");await p.click("#device button");
  for(const c of "1111")await p.click(`#pad [data-k="${c}"]`);
  await p.waitForSelector("#tablesView:not(.hidden)");await p.waitForTimeout(300);
  if(await p.isVisible("#annDlg"))await p.keyboard.press("Escape");
  await p.waitForSelector("#shibuDlg[open]",{timeout:6000}).catch(()=>{});await p.waitForTimeout(300);
  if(await p.isVisible("#shibuDlg"))await p.evaluate(()=>document.getElementById("shibuOk").click());
  await p.waitForTimeout(300);
  return {ctx,p,err};
}
async function perfil(p,tab,modo){
  await p.evaluate(()=>document.getElementById("btnShibu").click());await p.waitForSelector("#perfilDlg[open]");await p.waitForTimeout(300);
  if(tab&&tab!=="hoy"){await p.evaluate(([t,m])=>{if(m)VM.modo=m;document.querySelector('#perfilLado [data-hub="'+t+'"]').click();},[tab,modo||null]);await p.waitForTimeout(600);}
}
const texto=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s);return e?e.textContent.replace(/\s+/g," ").trim():"";},sel);
// (la máquina tiene 4 filas: el objeto se busca en la fila «Objetos», con el índice de la máquina)
const carta=async(p,id)=>{
  await p.waitForFunction(id=>{const i=vmItems().findIndex(t=>t&&t.fila==="objetos"&&t.id===id);return i>=0&&!!document.querySelector('#vmSlots .vm-slot[data-i="'+i+'"]');},id,{timeout:8000});
  return p.evaluate(id=>{const i=vmItems().findIndex(t=>t&&t.fila==="objetos"&&t.id===id);
    const s=document.querySelector('#vmSlots .vm-slot[data-i="'+i+'"]');s.scrollIntoView({block:"nearest"});s.click();return i;},id);};

(async()=>{await new Promise(r=>srv.listen(PORT,r));const b=await chromium.launch();
try{
// ---------------------------------------------------------------- E7 y E6: el Top maid con empate en el 2.º puesto
{
  const rk=[{puesto:1,nombre:"Nami",puntos:34,yo:false,estrellas:12},{puesto:2,nombre:"Mei",puntos:20,yo:true,estrellas:7},
            {puesto:2,nombre:"Luz",puntos:20,yo:false,estrellas:3},{puesto:ANTES?4:3,nombre:"Sol",puntos:9,yo:false,estrellas:1},
            {puesto:ANTES?5:4,nombre:"Rin",puntos:4,yo:false,estrellas:0}];
  const {ctx,p,err}=await tablet(b,{nombre:"Mei",ranking:rk,estrellas:est(7,3,1)});
  await perfil(p,"top");
  await foto(p,"E7");
  // (Parte 5: la tabla arcade) cada una en su fila con el puesto que manda la base; las empatadas dicen «EMPATE»
  const filas=await p.$$eval("#perfilBody .tp-fila",l=>l.map(f=>f.querySelector(".tp-rank").textContent+" "+f.querySelector(".tp-nom b").textContent+" "+f.querySelector(".tp-pts").textContent
    +" "+(f.className.match(/\bf[123]\b/)||["-"])[0]));
  ok(filas.join("|")==="1ST NAMI 34 f1|2NDEMPATE MEI 20 f2|2NDEMPATE LUZ 20 f2|3RD SOL 9 f3|4TH RIN 4 -",
    "E7: las empatadas en el 2.º tienen cada una su fila «2ND · EMPATE» (de plata) y Sol queda 3RD, de bronce; después Rin, 4TH ("+filas.join(", ")+")");
  ok(await p.locator("#perfilBody .tp-fila.yo").count()===1&&/MEI\s*◀ TÚ/.test(await texto(p,"#perfilBody .tp-fila.yo")),"E7: «◀ TÚ» en la fila de Mei, una de las empatadas");
  const aria=await p.getAttribute("#perfilBody .tp-arc","aria-label");
  ok(/2\.ª \(empate\) Mei \(tú\) y Luz con 20 tokens/.test(aria)&&/3\.ª Sol con 9 tokens/.test(aria)&&/4\.ª Rin con 4 tokens/.test(aria),
    "E7: el lector de pantalla dice «2.ª (empate) Mei (tú) y Luz», «3.ª Sol» y «4.ª Rin» ("+aria+")");
  const nota=await texto(p,"#perfilBody .olimpo-caja > .olimpo-nota:last-child");
  ok(/si empatan, cada una cobra el premio de su puesto/.test(nota)&&/TOKENS: los de las misiones del día \(no los de juegos ni misiones extra\)/.test(nota),
    "E6/E7: la nota dice que con empate cada una cobra su premio y que cuentan las misiones del día, no las extra de los potenciadores");
  await p.evaluate(()=>{const n=document.querySelector("#perfilBody .olimpo-caja > .olimpo-nota:last-child");n.scrollIntoView({block:"end"});});await p.waitForTimeout(200);
  await foto(p,"E6");
  ok(err.length===0,"E7: sin errores de JavaScript"+(err.length?": "+err.join(" | "):""));
  await ctx.close();
}
// ---------------------------------------------------------------- E15 y E9: la cajera (Hoy y Top maid)
{
  const rk=[{puesto:1,nombre:"Nami",puntos:12,yo:false,estrellas:4},{puesto:2,nombre:"Mei",puntos:7,yo:false,estrellas:3},{puesto:3,nombre:"Luz",puntos:4,yo:false,estrellas:1}];
  const n=ANTES?[12,20,30]:[25,35,45];
  const mis=[{nivel:1,slot:1,texto:"Cobra "+n[0]+" cuentas en el turno",puntos:1,tipo:"cobradas",actual:14,meta:n[0],hecha:ANTES},
    {nivel:2,slot:2,texto:"Cobra "+n[1]+" cuentas en el turno",puntos:2,tipo:"cobradas",actual:14,meta:n[1],hecha:false},
    {nivel:3,slot:3,texto:"Cobra "+n[2]+" cuentas en el turno",puntos:3,tipo:"cobradas",actual:14,meta:n[2],hecha:false},
    {nivel:0,slot:0,extra:true,texto:"Vende 3 artículos de la tienda del menú",puntos:1,tipo:"unidades",actual:0,meta:3,hecha:false}];
  const {ctx,p,err}=await tablet(b,{nombre:"Kai",grupo:"cajeras",ranking:rk,misiones:mis,estrellas:est(3,1,ANTES?0:1)});
  await perfil(p,"hoy");
  await foto(p,"E9");
  ok((await p.$$eval("#perfilBody .mis-card .mis-texto",l=>l.map(x=>x.textContent))).slice(0,3).join("|")==="Cobra 25 cuentas en el turno|Cobra 35 cuentas en el turno|Cobra 45 cuentas en el turno",
    "E9: la cajera ve sus misiones de cobrar con 25, 35 y 45 cuentas");
  await p.evaluate(()=>document.querySelector('#perfilLado [data-hub="top"]').click());await p.waitForTimeout(600);
  await foto(p,"E15");
  const linea=await p.evaluate(()=>{const e=document.querySelector("#perfilBody .top-cajera");if(!e)return null;const r=e.getBoundingClientRect();
    return {t:e.textContent,ve:r.top>=0&&r.bottom<=innerHeight&&r.width>0};});
  ok(linea&&linea.t==="Las cajeras no entran en el Top maid: tus tokens van a la máquina."&&linea.ve,"E15: en el Top maid de la cajera, a la vista, «Las cajeras no entran en el Top maid: tus tokens van a la máquina.»");
  ok(!/Tú todavía no sumas tokens/.test(await texto(p,"#perfilBody")),"E15: (a la cajera no le dice que todavía no suma tokens)");
  ok(err.length===0,"E15: sin errores de JavaScript"+(err.length?": "+err.join(" | "):""));
  await ctx.close();
}
{ // La mesera no ve esa línea
  const {ctx,p}=await tablet(b,{nombre:"Mei"});
  await perfil(p,"top");
  ok(await p.locator("#perfilBody .top-cajera").count()===0,"E15: la mesera no ve la línea de las cajeras");
  await ctx.close();
}
// ---------------------------------------------------------------- E3: los regalos de los niveles altos piden 30 días trabajados
// Lo que mandaba la base de antes: 104 estrellas fabricadas con el QR, nivel 5 y su premio gratis y premio extra; ahora,
// con el tope de 2 por día, 52 estrellas (nivel 5 con los niveles nuevos) pero 12 días trabajados
const E3=ANTES?{estrellas:est(104,40,5),regalo:true,canjes_dia:3}:{estrellas:est(52,12,5,{dias:12,dias_mejoras:30}),regalo:false,canjes_dia:2};
{ // En la Fire: lo dice la pantalla de la máquina (el carnet va angosto y el globo de Shibu no se ve)
  const {ctx,p,err}=await tablet(b,Object.assign({nombre:"Mei",mejoras:MEJORAS},E3));
  await perfil(p,"tienda","premios");
  // (el globo de Shibu escribe letra por letra)
  await p.waitForFunction(()=>{const g=document.getElementById("vmGlobo");return g&&(g.hidden||/\.$/.test(g.textContent));},null,{timeout:8000}).catch(()=>{});
  await p.waitForTimeout(300);
  await foto(p,"E3");
  const lcd=await p.evaluate(()=>{const m=document.getElementById("vmMsg"),r=m.getBoundingClientRect();return {t:m.textContent,ve:r.width>0&&r.top>=0&&r.bottom<=innerHeight};});
  // (16/12: la comida no tiene tope a la vista, así que ya no se nombra el «premio extra del día»)
  ok(lcd.t==="🎁 PREMIO GRATIS: CON 30 DÍAS TRABAJADOS · LLEVAS 12"&&lcd.ve
    &&await texto(p,"#vmGlobo")==="Tu premio gratis se abre con 30 días trabajados: llevas 12."
    &&(await p.$$eval("#vmSlots .vm-slot .vm-etiqueta",l=>l.map(x=>x.textContent).join())).indexOf("GRATIS")<0,
    "E3: con el nivel 5 y 12 días trabajados la máquina no regala el premio y su pantalla dice cuándo se abre («"+lcd.t+"»)");
  ok(err.length===0,"E3: sin errores de JavaScript"+(err.length?": "+err.join(" | "):""));
  await ctx.close();
}
{ // En la tablet grande (1280×800): arriba de «Hoy» (antes en el carnet; Edgar 13/12: el carnet, compacto)
  const {ctx,p,err}=await tablet(b,Object.assign({nombre:"Mei",mejoras:MEJORAS},JSON.parse(JSON.stringify(E3))),1280,800);
  await perfil(p,"hoy");
  await foto(p,"E3-carnet");
  const regalo=await texto(p,"#perfilBody .hub-regalo");
  ok(regalo==="🎁 Los regalos de tu nivel se abren con 30 días trabajados: llevas 12."&&!(await p.$("#perfilLado .hub-regalo")),"E3: «Hoy» dice que los regalos de su nivel se abren con 30 días trabajados («"+regalo+"»)");
  if(!ANTES){
    await p.evaluate(()=>{window.__AJ.estrellas.dias=30;window.__AJ.regalo=true;window.__AJ.canjes_dia=3;shibuPoll(false);});await p.waitForTimeout(700);
    ok(/Regalo de Leyenda: un llavero o una pulsera/.test(await texto(p,"#perfilBody .hub-regalo")),"E3: al cumplir los 30 días trabajados, «Hoy» muestra el regalo de Leyenda");
  }
  ok(err.length===0,"E3: sin errores de JavaScript"+(err.length?": "+err.join(" | "):""));
  await ctx.close();
}
// ---------------------------------------------------------------- E5: «Vende más que ayer» sin ventas de antes para comparar
{
  const mis=[MIS_MESERA[0],
    {nivel:2,slot:2,texto:"Vende más que tu promedio de la semana pasada",puntos:2,tipo:"vs_semana",actual:8,meta:ANTES?0.01:null,hecha:ANTES},
    {nivel:3,slot:3,texto:"Vende más que ayer",puntos:3,tipo:"vs_ayer",actual:8,meta:ANTES?0.01:null,hecha:ANTES},MIS_MESERA[3]];
  const {ctx,p,err}=await tablet(b,{nombre:"Mei",misiones:mis});
  await perfil(p,"hoy");await p.waitForTimeout(500);
  await foto(p,"E5");
  const cards=await p.$$eval("#perfilBody .mis-card",l=>l.map(c=>({t:c.querySelector(".mis-texto").textContent,a:c.querySelector(".mis-avance").textContent,
    w:c.querySelector(".mis-barra i").style.width,hecha:c.classList.contains("hecha")})));
  const vs=cards.filter(c=>/Vende más que/.test(c.t));
  ok(vs.length===2&&vs.every(c=>c.a==="Hoy no cuenta: no hay ventas tuyas de antes para comparar"&&c.w==="0%"&&!c.hecha),
    "E5: sin ventas suyas de antes, «Vende más que ayer» y «…tu promedio» dicen «Hoy no cuenta: no hay ventas tuyas de antes para comparar», con la barra vacía ("+vs.map(c=>c.a+" "+c.w).join(" / ")+")");
  ok(/Llevas 1 de 4 misiones|Llevas 0 de 4 misiones/.test(await texto(p,"#perfilBody .hub-cab")),"E5: (las demás misiones siguen igual)");
  ok(err.length===0,"E5: sin errores de JavaScript"+(err.length?": "+err.join(" | "):""));
  await ctx.close();
}
// ---------------------------------------------------------------- E10: la Taza y la Diadema juntas valen ×3 (no ×4)
{
  const mis=MIS_MESERA.map(m=>Object.assign({},m,{efecto:{mult:ANTES?4:3,mas:0,campanita:false}}));
  const activos=[{id:901,comodin:2,nombre:"Taza de Shibu",icono:"☕",efecto:"x2_hoy",dias:1,empieza:false,ocupa:true},
                 {id:902,comodin:1,nombre:"Diadema dorada",icono:"👑",efecto:"x2_todo",dias:6,empieza:false,ocupa:true}];
  const {ctx,p,err}=await tablet(b,{nombre:"Mei",misiones:mis,estrellas:est(31,9,4,{dias:40,dias_mejoras:30}),
    comodines:com({activos:activos,ocupados:2,catalogo:[CARTA.campana,CARTA.galleta,CARTA.taza]})});
  await perfil(p,"hoy");
  ok((await p.$$eval("#perfilBody .mis-card .mis-com",l=>l.map(x=>x.textContent))).every(x=>x==="×3"),"E10: con la Taza y la Diadema cada misión dice ×3 (lo que manda la base)");
  await p.evaluate(()=>{VM.modo="comodines";document.querySelector('#perfilLado [data-hub="tienda"]').click();});await p.waitForTimeout(600);
  await foto(p,"E10");
  // (Edgar, 9/12: la explicación sale al tocar: el globo de cada objeto dice el tope ×3, y el botón MANTÉN se ve en la Fire)
  await carta(p,3);await p.waitForTimeout(300);
  const info=await texto(p,"#vmInfo");
  // (Edgar, 13/12: cada objeto dice solo lo que hace; el tope ×3 lo dice Shibu al abrir la máquina, en recorrido-shibu.js)
  ok(/Qué hace:/.test(info)&&!/como máximo ×3/.test(info),"E10: al tocar un objeto, su tarjeta dice solo lo que hace («"+info+"»)");
  const boton=await p.evaluate(()=>{const r=document.getElementById("vmComprar").getBoundingClientRect(),c=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    return r.bottom<=innerHeight&&!!c&&(c.id==="vmComprar"||!!c.closest("#vmComprar"));});
  ok(boton,"E10: con la Campana elegida, el botón MANTÉN se ve entero");
  ok(err.length===0,"E10: sin errores de JavaScript"+(err.length?": "+err.join(" | "):""));
  await ctx.close();
}
// ---------------------------------------------------------------- E11: los niveles (por experiencia: Parte 8) y el sorteo de su nivel o el siguiente
{
  const cat=ANTES?[CARTA.taza,CARTA.diadema,CARTA.pin]:[CARTA.taza,CARTA.galleta,CARTA.libreta];
  const {ctx,p,err}=await tablet(b,{nombre:"Mei",estrellas:est(ANTES?3:40,3,ANTES?0:1),comodines:com({catalogo:cat})});
  await perfil(p,"tienda","comodines");
  await foto(p,"E11");
  const carnet=(await texto(p,"#perfilLado .carnet-estrellas .ce-num")).trim();
  ok(/^40\/150\s*XP$/.test(carnet)&&/nivel 2/.test(await p.getAttribute("#perfilLado .carnet-estrellas","aria-label")),"E11: con 40 de experiencia el carnet dice «40/150 XP» hacia el nivel 2 («"+carnet+"»)");
  ok((await p.$$eval("#vmSlots .vm-slot.com",l=>l.length))===3&&(await p.$$eval("#vmSlots .vm-slot.com.b-nivel",l=>l.map(x=>x.getAttribute("aria-label")).join())).includes("Libreta"),
    "E11: sus 3 cartas del día son de su nivel o del siguiente (la Libreta, de nivel 1, con candado)");
  // Sin «niveles» en lo que manda la base, la tablet usa los de ahora
  if(!ANTES){
    await p.evaluate(()=>{delete window.__AJ.estrellas.niveles;window.__AJ.estrellas.nivel=0;window.__AJ.estrellas.total=1;window.__AJ.estrellas.xp=5;VM.sel=null;shibuPoll(false);});await p.waitForTimeout(700);
    await carta(p,7);await p.waitForTimeout(300);
    ok(/NIVEL 1 \(25 DE EXPERIENCIA\)/.test(await texto(p,"#vmMsg"))||/nivel 1 \(25 de experiencia\)/i.test(await texto(p,"#vmInfo")),
      "E11: sin la lista de niveles, la tablet usa los de ahora (el nivel 1 se abre con 25 de experiencia)");
  }
  ok(err.length===0,"E11: sin errores de JavaScript"+(err.length?": "+err.join(" | "):""));
  await ctx.close();
}
{ // El carnet con sus estrellas (en la tablet grande; en la Fire va angosto)
  const {ctx,p}=await tablet(b,{nombre:"Mei",estrellas:est(3,3,ANTES?0:1)},1280,800);
  await perfil(p,"hoy");
  await foto(p,"E11-carnet");
  await ctx.close();
}
// ---------------------------------------------------------------- E13: la Foto de equipo pide pasar la meta por 10 %
{
  const {ctx,p,err}=await tablet(b,{nombre:"Mei",comodines:com({bandera:{de:"Nami",mia:false,cumplida:false},catalogo:[CARTA.foto,CARTA.taza,CARTA.galleta]})});
  await perfil(p,"hoy");
  await p.evaluate(()=>{const c=document.querySelector("#perfilBody .hub-com");if(c)c.scrollIntoView({block:"center"});});await p.waitForTimeout(300);
  await foto(p,"E13");
  // (Edgar, 14/12: en «Hoy» ya no salen los potenciadores, solo las misiones; la Foto de equipo es una meta de todas: «Retos de hoy»)
  ok(!(await p.locator("#perfilBody .hub-com:not(.hub-retos)").count())&&/Retos de hoy/.test(await p.textContent("#perfilBody"))
    &&/📸\s*Foto de equipo\s*La compró Nami · si el local pasa la meta por 10 %, \+1 para todas/.test(await p.textContent("#perfilBody .hub-retos")),
    "E13: «Hoy» ya no lista los potenciadores; la Foto de equipo de Nami sale en «Retos de hoy»");
  await p.evaluate(()=>{VM.modo="comodines";document.querySelector('#perfilLado [data-hub="tienda"]').click();});await p.waitForTimeout(600);
  await p.evaluate(()=>{SHIBU.est.comodines.catalogo[0].bloqueo="meta";VM.firma="";vmAlDia();});await p.waitForTimeout(300);
  await carta(p,21);await p.waitForTimeout(300);
  ok(/EL LOCAL YA PASÓ LA META DE HOY POR 10 %/.test(await texto(p,"#vmMsg")),"E13: con la meta ya pasada por 10 %, la máquina dice «EL LOCAL YA PASÓ LA META DE HOY POR 10 %»");
  ok(err.length===0,"E13: sin errores de JavaScript"+(err.length?": "+err.join(" | "):""));
  await ctx.close();
}
// ---------------------------------------------------------------- E12: los juegos no se traban si el internet se cuelga
{
  const {ctx,p,err}=await tablet(b,{nombre:"Mei"});
  // La base «se cuelga» a pedido: «nunca» (la jugada no llegó) o «llega» (la jugada se hizo, pero la respuesta se perdió)
  await p.evaluate(()=>{const o=sb.rpc.bind(sb);window.__rpcOrig=o;sb.rpc=function(n,a){const f=window.__CUELGA;
    if(f&&new RegExp(f.re).test(n)){if(f.modo==="llega")o(n,a);return new Promise(function(){});}return o(n,a);};});
  // (sin premio en las jugadas que sí llegan: así los puntos de arriba solo cambian por el punto que se cobró)
  await p.evaluate(()=>{window.__JGO={carretes:["ramen","sushi","dango"],casilla:3};});
  if(!ANTES)await p.evaluate(()=>{JGO_ESPERA_MS=1500;});
  await p.evaluate(()=>abrirJuegos());await p.waitForSelector("#jgoDlg[open]");await p.waitForFunction(()=>/Tokens: 3/.test(document.getElementById("jgoPuntos").textContent));
  await p.click('#jgoMenu [data-jgo="slot"]');await p.waitForSelector("#jgoSlot:not(.hidden)");await p.waitForTimeout(400);
  await p.evaluate(()=>{window.__CUELGA={re:"^jgo_tragamonedas$",modo:"nunca"};});
  await p.click("#jgoGirar");
  await p.waitForTimeout(ANTES?21500:2500);
  await foto(p,"E12");
  if(ANTES){await ctx.close();}else{   // (antes, la tragamonedas se queda trabada: no se puede seguir)
  const st=()=>p.evaluate(()=>({gira:document.getElementById("jgoSlot").classList.contains("girando"),off:document.getElementById("jgoGirar").disabled,
    res:document.getElementById("jgoSlotRes").textContent,bub:document.getElementById("jgoBub").textContent,puntos:document.getElementById("jgoPuntos").textContent,
    base:window.__S.jgo.puntos,jugadas:window.__S.jgo.jugadas}));
  let s=await st();
  ok(!s.gira&&!s.off&&s.res==="No llegó: no se cobró el token. Puedes volver a jugar."&&s.bub===s.res&&s.puntos==="Tokens: 3"&&s.base===3&&s.jugadas===0,
    "E12: sin respuesta a tiempo la tragamonedas se suelta, revisa en la base y dice «No llegó: no se cobró el token. Puedes volver a jugar.» ("+s.res+" · "+s.puntos+")");
  // La jugada sí llegó a la base, pero la respuesta se perdió: lo dice y los puntos de arriba quedan al día
  await p.evaluate(()=>{window.__CUELGA={re:"^jgo_tragamonedas$",modo:"llega"};});
  await p.click("#jgoGirar");await p.waitForTimeout(2500);
  s=await st();
  ok(!s.gira&&!s.off&&s.res==="Sí llegó: se cobró el token de la jugada. Mira tus tokens arriba."&&s.puntos==="Tokens: 2"&&s.base===2&&s.jugadas===1,
    "E12: si la jugada sí llegó, dice «Sí llegó: se cobró el token de la jugada…» y los tokens de arriba quedan al día ("+s.puntos+")");
  // Cerrar la ventana con una jugada esperando la suelta: al volver a abrir, se puede jugar
  await p.click('#jgoSlot [data-volver]');await p.click('#jgoMenu [data-jgo="rul"]');await p.waitForSelector("#jgoRul:not(.hidden)");await p.waitForTimeout(400);
  await p.evaluate(()=>{JGO_ESPERA_MS=60000;window.__CUELGA={re:"^jgo_ruleta$",modo:"nunca"};});
  await p.click("#jgoRulGirar");await p.waitForTimeout(400);
  const antesCerrar=await p.evaluate(()=>document.getElementById("jgoRulGirar").disabled);
  await p.click("#jgoCerrar");await p.evaluate(()=>{window.__CUELGA=null;abrirJuegos();});await p.waitForTimeout(500);
  await p.click('#jgoMenu [data-jgo="rul"]');await p.waitForSelector("#jgoRul:not(.hidden)");await p.waitForTimeout(400);
  ok(antesCerrar&&!(await p.isDisabled("#jgoRulGirar"))&&!(await p.evaluate(()=>JGO.ocupado)),"E12: cerrar la ventana suelta la ruleta que esperaba: al volver a abrir se puede girar");
  await p.click("#jgoRulGirar");await p.waitForFunction(()=>!document.getElementById("jgoRul").classList.contains("girando"),null,{timeout:15000});
  ok(/Salió Shibu|¡x[123]!/.test(await texto(p,"#jgoRulRes")),"E12: y la siguiente jugada sale normal ("+await texto(p,"#jgoRulRes")+")");
  // Blackjack: un «Pedir» sin respuesta suelta la mesa y la mano sigue donde quedó (2 puntos: para repartir y para «Otra mano»)
  await p.evaluate(()=>{JGO_ESPERA_MS=1500;window.__S.jgo.puntos=2;window.__JGO={mazo:["5♠","10♣","6♥","7♦","9♣"]};});
  await p.click('#jgoRul [data-volver]');await p.click('#jgoMenu [data-jgo="bj"]');await p.waitForSelector("#jgoBj:not(.hidden)");await p.waitForTimeout(300);
  await p.click(await p.isVisible("#jgoOtra")?"#jgoOtra":"#jgoRepartir");await p.waitForFunction(()=>!document.getElementById("jgoBj").classList.contains("girando"),null,{timeout:15000});
  await p.evaluate(()=>{window.__CUELGA={re:"^jgo_bj_accion$",modo:"nunca"};});
  await p.click("#jgoPedir");await p.waitForTimeout(2500);
  ok(!(await p.evaluate(()=>JGO.ocupado))&&await p.isVisible("#jgoPedir")&&!(await p.isDisabled("#jgoPedir"))&&/Tu mano sigue donde quedó/.test(await texto(p,"#jgoBjRes")),
    "E12: un «Pedir» sin respuesta suelta la mesa: «"+await texto(p,"#jgoBjRes")+"»");
  await p.evaluate(()=>{window.__CUELGA=null;});
  await p.click("#jgoPedir");await p.waitForFunction(()=>!document.getElementById("jgoBj").classList.contains("girando"),null,{timeout:15000});
  ok((await p.$$eval("#jgoBjJ .jgo-carta",l=>l.length))===3,"E12: al volver a tocar «Pedir» la mano sigue (llega la tercera carta)");
  // Un «Repartir» que sí llegó a la base pero cuya respuesta se perdió: dice que se cobró el punto y cómo ver la mano
  // (20 contra 17: con la mano ganada vuelve a 2 puntos; la que se reparte sin respuesta cobra 1)
  await p.click("#jgoPlantarse");await p.waitForFunction(()=>!document.getElementById("jgoBj").classList.contains("girando"),null,{timeout:15000});
  await p.evaluate(()=>{window.__CUELGA={re:"^jgo_bj_empezar$",modo:"llega"};});
  await p.click("#jgoOtra");await p.waitForTimeout(2500);
  ok(!(await p.evaluate(()=>JGO.ocupado))&&(await texto(p,"#jgoBjRes"))==="Sí llegó: se cobró el token de la jugada. Mira tus tokens arriba. Si tu mano quedó abierta, «Otra mano» te la muestra sin cobrar otro token."&&
    (await texto(p,"#jgoPuntos"))==="Tokens: 1"&&(await p.evaluate(()=>window.__S.jgo.puntos))===1,
    "E12: un «Otra mano» sin respuesta suelta la mesa y dice que se cobró el token y que el botón que se ve («Otra mano») muestra la mano sin cobrar otra vez («"+await texto(p,"#jgoBjRes")+"» · "+await texto(p,"#jgoPuntos")+")");
  await p.evaluate(()=>{window.__CUELGA=null;});
  ok(err.length===0,"E12: sin errores de JavaScript"+(err.length?": "+err.join(" | "):""));
  await ctx.close();
  }
}
// ---------------------------------------------------------------- E4: Gestión › Clientes, clientes nuevos con el mismo teléfono
{
  const ctx=await b.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1});const p=await ctx.newPage();
  const err=[];p.on("pageerror",e=>err.push(e.message));p.on("dialog",d=>d.accept().catch(()=>{}));
  await p.route("**/vendor/supabase-js-*/supabase.js",r=>r.fulfill({contentType:"application/javascript",body:"window.__MENU="+menu+";"+GFALSO}));
  await p.route("**/vendor/sentry-*/**",r=>r.fulfill({contentType:"application/javascript",body:""}));
  await p.goto(URL+"/gestion.html");await p.waitForSelector("#app:not(.hidden)",{timeout:8000});
  await p.click('#secs [data-sec="clientes"]');await p.click('#tabs [data-tab="clientes"]');await p.waitForSelector("#repList .rep",{timeout:5000});
  await p.waitForTimeout(600);
  if(!ANTES)await p.waitForSelector("#mtList .rep",{timeout:5000}).catch(()=>{});
  await p.evaluate(()=>{const c=document.getElementById("mtCard")||document.getElementById("repCard");c.scrollIntoView({block:"end"});});await p.waitForTimeout(300);
  await foto(p,"E4");
  const mt=await p.evaluate(()=>{const c=document.getElementById("mtCard");return c&&!c.hidden?{t:c.textContent.replace(/\s+/g," "),unir:c.querySelectorAll("[data-unir]").length,
    filas:[...c.querySelectorAll("tbody tr")].map(r=>[...r.children].map(x=>x.textContent).join("|"))}:null;});
  ok(mt&&/Clientes nuevos con el mismo teléfono/.test(mt.t)&&/Solo para revisar/.test(mt.t)&&/28 nov.* · 04145556107 · 2 clientes/.test(mt.t)
    &&mt.filas.join(" / ")==="Rin Díaz|V20111222|04145556107|19:42|Mei / Zoe Díaz|—|0414-555.61.07|19:58|Mei"&&mt.unir===0,
    "E4: Gestión › Clientes lista aparte los 2 clientes nuevos con el mismo teléfono creados el 28/11, con quién abrió la mesa y sin botón de unir ("+(mt?mt.filas.join(" / "):"no está")+")");
  ok(/Misma cédula · 2 clientes/.test(await texto(p,"#repList")),"E4: los posibles repetidos siguen siendo solo por cédula");
  ok(err.length===0,"E4: sin errores de JavaScript"+(err.length?": "+err.join(" | "):""));
  await ctx.close();
}
}catch(e){fallos++;console.log("FALLÓ: la prueba se detuvo: "+e.message);}
await b.close();srv.close();
if(ANTES){console.log("Capturas de antes guardadas"+(CAP?" en "+CAP:""));process.exit(0);}
if(fallos){console.log(fallos+" prueba(s) fallaron");process.exit(1);}console.log("TODAS LAS PRUEBAS DE LA ECONOMÍA DE LOS JUEGOS EN LA TABLET PASARON");})();
