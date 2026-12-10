// Arreglos de Shibu en la tablet (auditoría del 25/11, aprobados por Edgar), en los 7 tamaños de las tablets y teléfonos:
//  s3 con una carta que pide elegir (a quién, qué misión), el botón MANTÉN siempre a la vista y las opciones se deslizan
//  s4 lo que dio una carta instantánea (la Cápsula gachapón) se lee aunque el globo de Shibu esté escondido
//  s5 al Control de consola no se reta a una cajera; pasada su hora límite dice hasta qué hora se compra
//  s6 un error de compra y el «revisando si se compró» se leen también en el teléfono acostado
//  s8 en el blackjack la tablet dice cuántas cartas ve al pedir (la base ignora un «Pedir» repetido)
//  s9 los nombres aprobados de las cartas (Libreta de pedidos, Galleta de la fortuna, Control de consola, Espejito…)
// Usa el Supabase falso y las funciones falsas de recorrido-shibu.js. Uso: node pruebas-navegador/arr-shibu.js
// (RAIZ=otra/carpeta prueba otra copia del sistema; TAMANOS=962x601,390x844 solo esos tamaños)
"use strict";
const fs=require("fs"),path=require("path"),http=require("http"),{chromium}=require("playwright");
const ROOT=process.env.RAIZ?path.resolve(process.env.RAIZ):path.join(__dirname,"..");let fallos=0;
function ok(c,m){if(c)console.log("ok: "+m);else{fallos++;console.log("FALLÓ: "+m);}}
const T={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2"};
const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split("?")[0]));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
const FALSO_MIS=(fs.readFileSync(path.join(ROOT,"pruebas-navegador/recorrido-shibu.js"),"utf8").match(/const FALSO_MIS=`([\s\S]*?)`;\n/)||[])[1];
if(!FALSO_MIS){console.log("FALLÓ: no encontré las funciones falsas de recorrido-shibu.js");process.exit(1);}
const menu=fs.readFileSync(path.join(ROOT,"data/menu.json"),"utf8");
// 11 compañeras (Luz es cajera: no anota pedidos), la Comandera nueva (pregunta qué misión), el Cupcake (a quién), el Control
// de consola (a quién retas) y la Cápsula gachapón (da un premio al azar); y fallas a pedido
const EXTRA=`(function(){ var M=window.__MIS, R=window.__R;
  M.comodines.companeras=[{id:2,nombre:'Nami',anota:true},{id:3,nombre:'Luz',anota:false},{id:4,nombre:'Sol',anota:true},{id:5,nombre:'Rin',anota:true},
    {id:6,nombre:'Kai',anota:true},{id:7,nombre:'Zoe',anota:true},{id:8,nombre:'Mei Sakamoto',anota:true},{id:9,nombre:'Nami Kobayashi',anota:true},
    {id:10,nombre:'Luz Marina',anota:true},{id:11,nombre:'Sol Aranda',anota:true},{id:12,nombre:'Rin Kurosawa',anota:true}];
  M.comodines.vitrina=0; M.comodines.reglas={activos:2,semana:3,suman:true,duelo_hasta:18};
  M.comodines.catalogo=[
    {id:22,nombre:'Cupcake para una amiga',texto:'Le regalas 3 tokens a otra maid',icono:'🧁',efecto:'regalo',nivel:2,puntos:4,dias:null,bloqueo:null,elige:'companera'},
    {id:11,nombre:'Comandera nueva',texto:'Cambia una misión de hoy por otra del mismo nivel',icono:'🧾',efecto:'cambio',nivel:0,puntos:2,dias:null,bloqueo:null,elige:'mision'},
    {id:23,nombre:'Control de consola',texto:'Retas a una compañera: si hoy vendes más que ella, ganas 4 tokens (ella no pierde nada)',icono:'🎮',efecto:'duelo',nivel:0,puntos:2,dias:1,bloqueo:null,elige:'companera'},
    {id:25,nombre:'Cápsula gachapón',texto:'Te da un premio al azar de la máquina; a veces uno mejor que lo que pagaste',icono:'🔮',efecto:'premio_sorpresa',nivel:1,puntos:7,dias:null,bloqueo:null,elige:null},
    {id:2,nombre:'Taza de Shibu',texto:'Duplica los tokens de tus misiones de hoy',icono:'☕',efecto:'x2_hoy',nivel:0,puntos:3,dias:1,bloqueo:null,elige:null},
    {id:21,nombre:'Foto de equipo',texto:'Si hoy el local llega a la meta, todas las maids ganan +1 token (la compra una, ganan todas)',icono:'📸',efecto:'bandera',nivel:0,puntos:1,dias:1,bloqueo:'bandera',elige:null},
    {id:24,nombre:'Tarjeta de sellos',texto:'Tu próximo premio de la máquina cuesta 30 % menos',icono:'🎫',efecto:'cupon',nivel:2,puntos:2,dias:7,bloqueo:'comprado',elige:null}];
  M.misiones.forEach(function(m){ m.slot=m.extra?0:m.nivel; });
  M.misiones[2].texto='Vende uno de cada sección: entrada, ramen, sushi, especial, postre y bebida';   // (la más larga de la lista)
  M.puntos[1]=60;
  var orig=R.com_comprar;
  R.com_comprar=function(a){ if(window.__falla) throw {message:window.__falla}; if(window.__sinRed) throw {message:'TypeError: Failed to fetch'};
    var r=orig(a); if(a.p_comodin===25){ r.mensaje='¡Te salió Gyozas! Va a cocina'; r.premio={id:77,nombre:'Gyozas',dish_id:13}; } return r; };
})();`;
const MIDE=`window.__mide=function(sel){
  var el=typeof sel==="string"?document.querySelector(sel):sel; if(!el) return {existe:false};
  var r=el.getBoundingClientRect(), vw=innerWidth, vh=innerHeight, cs=getComputedStyle(el);
  var visible=r.width>0&&r.height>0&&cs.visibility!=="hidden"&&cs.display!=="none";
  var dentro=r.left>=-0.5&&r.top>=-0.5&&r.right<=vw+0.5&&r.bottom<=vh+0.5;
  var cx=Math.min(vw-1,Math.max(0,r.left+r.width/2)), cy=Math.min(vh-1,Math.max(0,r.top+r.height/2)), hit=document.elementFromPoint(cx,cy);
  var toca=!!hit&&(hit===el||el.contains(hit));
  return {existe:true,ve:visible&&dentro&&toca,r:[Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)],
          tapa:toca?null:hit&&((hit.id?"#"+hit.id:"")+"."+String(hit.className).slice(0,40))};
};
// ¿Se alcanza deslizando y se puede tocar? Lo que se ve de él (dentro de la pantalla y de lo que se desliza) da al menos
// 20 px y su centro no lo tapa nada (una opción más alta que su caja se lee deslizando dentro de ella)
window.__alcanza=function(el){
  el.scrollIntoView({block:"nearest"});
  var r=el.getBoundingClientRect(), t=Math.max(r.top,0), b=Math.min(r.bottom,innerHeight), l=Math.max(r.left,0), d=Math.min(r.right,innerWidth);
  for(var a=el.parentElement;a;a=a.parentElement){ var cs=getComputedStyle(a);
    if(/auto|scroll|hidden|clip/.test(cs.overflowY+" "+cs.overflowX)){ var q=a.getBoundingClientRect(); t=Math.max(t,q.top); b=Math.min(b,q.bottom); l=Math.max(l,q.left); d=Math.min(d,q.right); } }
  if(b-t<20||d-l<20) return {existe:true,ve:false,r:[Math.round(l),Math.round(t),Math.round(d),Math.round(b)]};
  var h=document.elementFromPoint((l+d)/2,(t+b)/2), toca=!!h&&(h===el||el.contains(h));
  return {existe:true,ve:toca,r:[Math.round(l),Math.round(t),Math.round(d),Math.round(b)],tapa:toca?null:h&&((h.id?"#"+h.id:"")+"."+String(h.className).slice(0,40))};
};
// ¿Se lee este texto? Algún elemento de Mi perfil que lo diga, a la vista y sin nada encima
window.__seLee=function(re){
  var hay=[].slice.call(document.querySelectorAll("#perfilDlg *")).filter(function(el){ return el.children.length===0&&new RegExp(re).test(el.textContent); });
  return hay.some(function(el){ return __mide(el).ve; });
};`;
const SIZES=(process.env.TAMANOS||"962x601,601x962,1280x800,390x844,844x390,360x740,740x360").split(",").map(s=>s.split("x").map(Number));
const desc=m=>!m||!m.existe?"no está":m.ve?"se ve":"no se ve "+JSON.stringify(m.r)+(m.tapa?" (lo tapa "+m.tapa+")":"");

async function abrir(b,w,h){
  const ctx=await b.newContext({viewport:{width:w,height:h},hasTouch:w!==1280,isMobile:Math.min(w,h)<600});const p=await ctx.newPage();
  const err=[];p.on("pageerror",e=>err.push(e.message));p.on("dialog",d=>d.accept());
  await p.route("**/vendor/supabase-js-*/supabase.js",r=>r.fulfill({contentType:"application/javascript",body:"window.__MENU="+menu+";"+fs.readFileSync(path.join(ROOT,"pruebas-navegador/supabase-falso.js"),"utf8")+"\n"+FALSO_MIS+"\n"+EXTRA}));
  await p.addInitScript(MIDE);
  await p.goto("http://localhost:8925/pos.html");await p.fill("#devEmail","a@b.c");await p.fill("#devPass","x");await p.click("#device button");
  for(const c of "1111")await p.click(`#pad [data-k="${c}"]`);
  await p.waitForSelector("#tablesView:not(.hidden)");await p.waitForTimeout(300);
  if(await p.isVisible("#annDlg"))await p.keyboard.press("Escape");
  await p.waitForSelector("#shibuDlg[open]",{timeout:6000}).catch(()=>{});await p.waitForTimeout(200);
  if(await p.isVisible("#shibuDlg"))await p.evaluate(()=>document.getElementById("shibuOk").click());
  await p.waitForTimeout(200);
  // La base lenta a pedido (para ver el «revisando»)
  await p.evaluate(()=>{const o=sb.rpc.bind(sb);sb.rpc=function(n,a){return window.__lento&&new RegExp(window.__lento).test(n)?new Promise(r=>setTimeout(()=>r(o(n,a)),1500)):o(n,a);};});
  await p.evaluate(()=>document.getElementById("btnShibu").click());await p.waitForSelector("#perfilDlg[open]");await p.waitForTimeout(300);
  await p.evaluate(()=>{VM.modo="comodines";document.querySelector('#perfilLado [data-hub="tienda"]').click();});
  await p.waitForSelector("#perfilBody .vm");await p.waitForTimeout(500);
  return {ctx,p,err};
}
// La carta de ese id en el vidrio
// (la máquina tiene 4 filas: el objeto se busca en la fila «Objetos», con el índice de la máquina)
const carta=(p,id)=>p.evaluate(id=>{const i=vmItems().findIndex(t=>t&&t.fila==="objetos"&&t.id===id);
  const s=document.querySelector('#vmSlots .vm-slot[data-i="'+i+'"]');s.scrollIntoView({block:"nearest"});s.click();return i;},id);
const boton=p=>p.evaluate(()=>__mide("#vmComprar"));

(async()=>{await new Promise(r=>srv.listen(8925,r));const b=await chromium.launch();
try{
for(const [w,h] of SIZES){
  const k=w+"×"+h;const {ctx,p,err}=await abrir(b,w,h);
  // s3) El Cupcake pregunta a quién (11 compañeras): el botón se ve; la última compañera se alcanza deslizando y el botón sigue ahí
  await carta(p,22);await p.waitForTimeout(250);
  let m=await boton(p);
  const ops=await p.evaluate(()=>document.querySelectorAll("#vmElige .vm-ops button").length);
  const ult=await p.evaluate(()=>__alcanza(document.querySelector('#vmElige button[data-v="12"]')));await p.waitForTimeout(150);
  const m2=await boton(p);
  await p.evaluate(()=>document.querySelector('#vmElige button[data-v="12"]').click());await p.waitForTimeout(150);
  const m3=await boton(p),on=await p.evaluate(()=>!document.getElementById("vmComprar").disabled&&VM.datos&&VM.datos.para===12);
  ok(ops===11&&m.ve&&ult.ve&&m2.ve&&m3.ve&&on,
    k+": s3 Cupcake con 11 compañeras: el botón MANTÉN se ve ("+desc(m)+"), la última se alcanza deslizando ("+desc(ult)+") y con ella elegida el botón se prende a la vista ("+desc(m3)+")");
  // s3) La Comandera nueva pregunta qué misión (textos largos): el botón se ve y la última misión se alcanza
  await carta(p,11);await p.waitForTimeout(250);
  m=await boton(p);
  const ultM=await p.evaluate(()=>{const l=document.querySelectorAll("#vmElige .vm-ops button");return __alcanza(l[l.length-1]);});await p.waitForTimeout(150);
  const mm=await boton(p);
  await p.evaluate(()=>{const l=document.querySelectorAll("#vmElige .vm-ops button");l[l.length-1].click();});await p.waitForTimeout(150);
  const mm2=await boton(p),onM=await p.evaluate(()=>!document.getElementById("vmComprar").disabled&&VM.datos&&VM.datos.nivel===3);
  ok(m.ve&&ultM.ve&&mm.ve&&mm2.ve&&onM,k+": s3 Comandera nueva: el botón se ve ("+desc(m)+"), la última misión se alcanza ("+desc(ultM)+") y elegida se puede comprar ("+desc(mm2)+")");
  // s5) Al Control de consola solo se reta a quien anota pedidos (Luz es cajera)
  await carta(p,23);await p.waitForTimeout(250);
  const rivales=await p.evaluate(()=>[...document.querySelectorAll("#vmElige .vm-ops button")].map(x=>x.textContent));
  m=await boton(p);
  ok(rivales.length===10&&rivales.indexOf("Luz")<0&&/¿A quién retas\?/.test(await p.textContent("#vmElige"))&&m.ve,
    k+": s5 al Control de consola solo se reta a las que anotan pedidos (sin Luz, la cajera) y el botón se ve");
  // s6) La base rechaza la compra: el porqué se lee en la tarjeta (también en el teléfono acostado)
  await carta(p,2);await p.waitForTimeout(200);
  await p.evaluate(()=>{window.__falla="Ya tienes 2 cartas activas: espera a que se acabe una";vmComprar();});
  await p.waitForFunction(()=>!VM.ocupada,null,{timeout:6000}).catch(()=>{});await p.waitForTimeout(200);
  ok(await p.evaluate(()=>__seLee("espera a que se acabe una")),k+": s6 si la base rechaza la compra, se lee por qué («Ya tienes 2 cartas activas…»)");
  // s6) Sin internet: se lee que está revisando si se compró y después que no se compró
  await p.evaluate(()=>{window.__falla=null;window.__sinRed=true;window.__lento="^mis_estado$";});
  await carta(p,2);await p.waitForTimeout(200);
  await p.evaluate(()=>vmComprar());await p.waitForTimeout(500);
  const rev=await p.evaluate(()=>VM.revisando&&__seLee("revisando si se compr"));
  await p.waitForFunction(()=>!VM.revisando,null,{timeout:8000}).catch(()=>{});await p.waitForTimeout(200);
  ok(rev&&await p.evaluate(()=>__seLee("No se compró")),k+": s6 sin internet se lee «revisando si se compró» mientras revisa y después «No se compró»");
  await p.evaluate(()=>{window.__sinRed=false;window.__lento=null;});
  // s4) La Cápsula gachapón: lo que salió se lee aunque el globo de Shibu y la bandeja estén escondidos
  await carta(p,25);await p.waitForTimeout(200);
  await p.evaluate(()=>vmComprar());
  await p.waitForFunction(()=>!VM.ocupada,null,{timeout:8000}).catch(()=>{});await p.waitForTimeout(600);
  ok(await p.evaluate(()=>__seLee("Te salió Gyozas")),k+": s4 al comprar la Cápsula gachapón se lee «¡Te salió Gyozas! Va a cocina»");
  if(process.env.CAPTURA_ARR)await p.screenshot({path:path.join(process.env.CAPTURA_ARR,"arr-"+w+"x"+h+".png")});
  ok(err.length===0,k+": sin errores de JavaScript"+(err.length?" ("+err.join(" | ")+")":""));
  await ctx.close();
}
// s5 y s9 en la tablet de 1280×800: la hora límite del reto, los nombres aprobados y el blackjack
const {ctx,p,err}=await abrir(b,1280,800);
await p.evaluate(()=>{const c=SHIBU.est.comodines.catalogo.find(x=>x.id===23);c.bloqueo="tarde";VM.firma="";vmAlDia();});await p.waitForTimeout(200);
await carta(p,23);await p.waitForTimeout(200);
ok(/Hasta las 6 p\. m\./.test(await p.evaluate(()=>document.querySelector("#vmSlots .vm-slot.b-tarde .vm-bloq").textContent))
  &&/CONTROL DE CONSOLA · SE COMPRA HASTA LAS 6 P\. M\. · VUELVE MAÑANA/.test(await p.textContent("#vmMsg"))
  &&/Se compra hasta las 6 p\. m\./.test(await p.textContent("#vmInfo")),"s5: pasada la hora límite, la carta dice «Hasta las 6 p. m.» y la pantalla, hasta qué hora se compra");
await carta(p,21);await p.waitForTimeout(150);
const lcdFoto=await p.textContent("#vmMsg");
await carta(p,24);await p.waitForTimeout(150);
const lcdComprado=await p.textContent("#vmMsg");
ok(/HOY YA HAY FOTO DE EQUIPO/.test(lcdFoto)&&/YA LA COMPRASTE HOY · MAÑANA SALEN OTRAS/.test(lcdComprado),"s9: la pantalla dice «Hoy ya hay Foto de equipo» y «Ya la compraste hoy · mañana salen otras»");
// «Hoy»: las misiones de las cartas con su nombre aprobado y el reto con el Control de consola
await p.evaluate(()=>{const M=window.__MIS;
  M.misiones.push({nivel:1,slot:11,origen:'extra_facil',texto:'Vende 2 bebidas',puntos:1,tipo:'unidades',actual:0,meta:2,hecha:false},
                  {nivel:3,slot:13,origen:'extra_dificil',texto:'Vende 8 postres',puntos:3,tipo:'unidades',actual:0,meta:8,hecha:false},
                  {nivel:2,slot:12,origen:'doble_media',texto:'Vende 4 especiales',puntos:2,tipo:'unidades',actual:0,meta:4,hecha:false},
                  {nivel:2,slot:15,origen:'sorpresa',sorpresa:true,texto:'Vende 3 postres',puntos:4,tipo:'unidades',actual:0,meta:3,hecha:false});
  M.comodines.duelos=[{id:5,reta:true,con:'Nami'},{id:6,reta:false,con:'Sol'}];});
await p.evaluate(()=>{document.querySelector('#perfilLado [data-hub="hoy"]').click();});await p.waitForTimeout(300);
await p.evaluate(()=>shibuPoll(false));await p.waitForTimeout(700);
const hoy=await p.textContent("#perfilBody");
ok(/🗒️ Libreta de pedidos/.test(hoy)&&/📓 Cuaderno de retos/.test(hoy)&&/📒 Agenda de mañana/.test(hoy)&&/🥠 Galleta de la fortuna/.test(hoy)&&!/Pergamino|🎲 Sorpresa/.test(hoy),
  "s9: las misiones de las cartas dicen de qué carta salieron (Libreta de pedidos, Cuaderno de retos, Agenda de mañana, Galleta de la fortuna)");
ok(/🎮\s*Control de consola\s*Retaste a Nami: si desde el reto vendes más que ella, ganas 4 tokens/.test(hoy)&&/Sol te retó hoy/.test(hoy)&&!/Duelo|⚔️/.test(hoy),
  "s9/s5: «Tus cartas» muestra el reto como «Control de consola» (lo que cuenta es lo vendido desde el reto)");
await p.click("#perfilClose");await p.waitForTimeout(300);
// Blackjack: al pedir, la tablet dice cuántas cartas ve; con el Espejito de bolsillo dice su nombre
await p.evaluate(()=>{const R=window.__R,o=R.jgo_bj_accion,e=R.jgo_bj_empezar;window.__bj=[];
  R.jgo_bj_accion=function(a){window.__bj.push(a.p_cartas);return o(a);};
  R.jgo_bj_empezar=function(a){const r=e(a);r.espia=true;r.crupier=[r.crupier[0],'9♦'];return r;};
  window.__JGO={mazo:["2♠","10♣","3♥","9♦","4♦","5♣","6♠"]};abrirJuegos();});
await p.waitForSelector("#jgoDlg[open]");await p.waitForTimeout(400);
await p.click('#jgoMenu [data-jgo="bj"]');await p.waitForSelector("#jgoBj:not(.hidden)");await p.waitForTimeout(200);
await p.click("#jgoRepartir");await p.waitForFunction(()=>!document.getElementById("jgoBj").classList.contains("girando"),null,{timeout:10000});
const espejo=await p.textContent("#jgoBub");
await p.click("#jgoPedir");await p.waitForFunction(()=>!document.getElementById("jgoBj").classList.contains("girando"),null,{timeout:10000});
await p.click("#jgoPedir");await p.waitForFunction(()=>!document.getElementById("jgoBj").classList.contains("girando"),null,{timeout:10000});
ok(JSON.stringify(await p.evaluate(()=>window.__bj))==="[2,3]",
  "s8: al pedir, la tablet manda cuántas cartas ve en su mano (2 y después 3): la base ignora un «Pedir» repetido con la mano vieja");
ok(/Espejito de bolsillo/.test(espejo)&&!/bajo la manga/.test(espejo),"s9: con el Espejito de bolsillo, Shibu dice su nombre al mostrar la carta del crupier («"+espejo.trim().slice(0,60)+"…»)");
ok(err.length===0,"1280×800: sin errores de JavaScript"+(err.length?" ("+err.join(" | ")+")":""));
await ctx.close();
}catch(e){fallos++;console.log("FALLÓ: "+e.message);}
await b.close();srv.close();
if(fallos){console.log(fallos+" prueba(s) fallaron");process.exit(1);}
console.log("TODAS LAS PRUEBAS DE LOS ARREGLOS DE SHIBU EN LA TABLET PASARON");
})();
