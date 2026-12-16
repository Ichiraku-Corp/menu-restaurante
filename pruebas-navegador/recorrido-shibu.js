// Misiones de Shibu en la tablet: bienvenida del día (Shibu de cuerpo entero), celebración con el sello y las monedas
// que vuelan al botón «Mi perfil», avisos de avance, Mi perfil a pantalla completa (carnet, Hoy, Mis ventas, Top maid en
// podio olímpico y la Expendedora), el premio del mes de la Top maid y la pestaña «Maids».
// Uso: node pruebas-navegador/recorrido-shibu.js   (CAPTURA_SHIBU=carpeta guarda capturas a 1280×800)
"use strict";
const fs=require("fs"),path=require("path"),http=require("http"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");let fallos=0;function ok(c,m){if(c)console.log("ok: "+m);else{fallos++;console.log("FALLÓ: "+m);}}
const T={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2"};
const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
const CAP=process.env.CAPTURA_SHIBU||"";if(CAP)fs.mkdirSync(CAP,{recursive:true});
// Las funciones de misiones y tienda, falsas, con estado en window.__MIS (la base de verdad se prueba en supabase/pruebas/99-misiones.sql)
const FALSO_MIS=`(function(){ var R=window.__R,S=window.__S;
  var M=window.__MIS={saludo:{},nuevos:{},puntos:{1:8,2:12},canjes:[],marcar:[],seq:50,top:null,topVisto:[],
    misiones:[{nivel:1,texto:'Vende 3 postres',puntos:1,tipo:'unidades',actual:1,meta:3,hecha:false},
              {nivel:2,texto:'Comanda promedio de $18 o más (mínimo 8 comandas)',puntos:2,tipo:'promedio',actual:14.5,meta:18,hecha:false},
              {nivel:3,texto:'Equipo: el local pasa la meta del día por 20 %',puntos:3,tipo:'equipo_meta',actual:310,meta:540,hecha:false,equipo:true},
              {nivel:0,extra:true,texto:'Vende 3 artículos de la tienda del menú',puntos:1,tipo:'unidades',actual:1,meta:3,hecha:false}],
    tienda:[{id:1,nombre:'Refresco',puntos:6,dish_id:29,ventana:'fija'},{id:2,nombre:'Taiyaki',puntos:7,dish_id:24,ventana:'fija'},{id:3,nombre:'Amaterasu',puntos:10,dish_id:7,ventana:'rota',quedan:4},
            {id:4,nombre:'Dorayaki',puntos:6,dish_id:25,ventana:'rota',quedan:2},{id:5,nombre:'Milk Tea',puntos:10,dish_id:32,ventana:'premium',bloqueo:'nivel'}],
    estrellas:{total:7,mes:3,xp:61,xp_mes:19,mesas:26,nivel:1,nombre:'Debut',siguiente:150,siguiente_nombre:'Idol del local',falta:89,niveles:[25,150,450,1000,2000],nombres:['Debut','Idol del local','Estrella','Superestrella','Leyenda']},
    mejoras:{bronce:1,nombre:1,ventana:2,plata:3,oro:4,canje:4,gratis:4,animado:5,llavero:5,corona:5,premium:2},compras:[],elegidos:[],vistosCom:[],coronaSakura:false,
    // Logros (Edgar, 3/12): 3 ganados de 87, uno visible con avance, uno misterioso y los nuevos que anuncia la tablet
    logros:{ganados:3,total:87,puntos:4,nuevos:[]},logrosVistos:[],logrosPedidos:0,
    logrosLista:[{n:1,rareza:'comun',puntos:1,misterioso:false,ganado:true,at:'2026-11-24T19:10:00Z',nombre:'Primer bocado',texto:'Una comanda que abriste queda cobrada.'},
      {n:2,rareza:'comun',puntos:1,misterioso:false,ganado:true,at:'2026-11-24T19:10:00Z',nombre:'Vende tu primer Hokage',texto:'Vende 1 Hokage.'},
      {n:3,rareza:'comun',puntos:1,misterioso:false,ganado:false,nombre:'¡Itadakimasu!',texto:'Vende 150 ramen.',actual:57,meta:150},
      {n:5,rareza:'comun',puntos:1,misterioso:true,ganado:false,pista:'Lo dulce también suma.'},
      {n:38,rareza:'poco',puntos:2,misterioso:true,ganado:true,at:'2026-11-23T20:40:00Z',nombre:'Ronda de ramen',texto:'Una comanda tuya con 5 ramen o más.'},
      {n:67,rareza:'raro',puntos:3,misterioso:false,ganado:false,nombre:'Noche de ramen',texto:'Vende 30 ramen en un mismo turno.',actual:12,meta:30,mejor:true},
      {n:93,rareza:'legendario',puntos:5,misterioso:true,ganado:false,pista:'El sombrero de Hokage, una y otra vez.'}],
    comodines:{reglas:{activos:2,semana:3,suman:true},vitrina:3,semana:0,ocupados:0,activos:[],insignias:[],avisos:[],mapa:null,bandera:null,duelos:[],hora_feliz:0,
      companeras:[{id:2,nombre:'Nami'},{id:3,nombre:'Luz'}],
      catalogo:[{id:2,nombre:'Taza de Shibu',texto:'Duplica los tokens de tus misiones de hoy',icono:'☕',efecto:'x2_hoy',nivel:0,puntos:3,dias:1,bloqueo:null,elige:null},
                {id:1,nombre:'Diadema dorada',texto:'Duplica los tokens de tus misiones',icono:'👑',efecto:'x2_todo',nivel:3,puntos:20,dias:7,bloqueo:'nivel',elige:null},
                {id:22,nombre:'Regalo para una compañera',texto:'Le regalas 3 tokens a otra maid',icono:'🎁',efecto:'regalo',nivel:0,puntos:4,dias:null,bloqueo:null,elige:'companera'}]}};
  function quien(a){ var e=S.staff.find(function(x){return x.id===a.p_emp}); if(!e||e.pin!==a.p_pin) throw {message:'PIN incorrecto. Vuelve a entrar.'}; return e; }
  R.mis_estado=function(a){ var e=quien(a); return {juega:true,activo:true,fecha:'2026-11-24',tipo_dia:'normales',nombre:e.name,saludo_hoy:!!M.saludo[e.id],
    misiones:M.misiones,nuevos:M.nuevos[e.id]||[],puntos:M.puntos[e.id]||0,tienda:M.tienda,
    canjes:M.canjes.filter(function(c){return c.emp===e.id;}),juegos:{activo:true},grupo:'meseras',
    estrellas:M.estrellas,regalo:false,canjes_hoy:M.canjes.filter(function(c){return c.emp===e.id;}).length,canjes_dia:2,premium_nivel:2,mejoras:M.mejoras,comodines:M.comodines,
    ranking:[{puesto:1,nombre:'Sakura',puntos:34,yo:false,estrellas:12,corona:M.coronaSakura,logros:12},{puesto:2,nombre:e.name,puntos:20,yo:true,estrellas:7,logros:3},{puesto:3,nombre:'Hana',puntos:18,yo:false,estrellas:3,logros:5},{puesto:4,nombre:'Yumi',puntos:9,yo:false,estrellas:1,logros:2}],
    premios_top:[10,6,3],campeona:{mes:'2026-10-01',nombre:'Sakura'},top_premio:M.top&&M.topVisto.indexOf(M.top.id)<0?M.top:null,
    logros:M.logros?{ganados:M.logros.ganados,total:M.logros.total,puntos:M.logros.puntos,por_cobrar:M.logros.por_cobrar||0,nuevos:M.logros.nuevos.filter(function(x){return M.logrosVistos.indexOf(x.id)<0;})}:null}; };
  R.log_lista=function(a){ quien(a); M.logrosPedidos++; var pc=M.logrosLista.filter(function(x){return x.cobrar;});
    return {ganados:M.logros.ganados,total:M.logros.total,puntos:M.logros.puntos,grupo:'meseras',por_cobrar:pc.length,pendientes:pc.reduce(function(t,x){return t+x.puntos;},0),lista:M.logrosLista}; };
  // Parte 3 (Edgar, 12/12): los tokens de un logro se reclaman tocando «Reclamar» (o «Reclamar todo»)
  R.log_reclamar=function(a){ var e=quien(a), l=M.logrosLista.filter(function(x){return x.cobrar&&(a.p_id==null||x.id===a.p_id);});
    if(a.p_id!=null&&!l.length) throw {message:'Ese logro ya está reclamado'};
    var t=0; l.forEach(function(x){x.cobrar=false;t+=x.puntos;}); M.puntos[e.id]=(M.puntos[e.id]||0)+t; M.logros.puntos+=t;
    M.logros.por_cobrar=M.logrosLista.filter(function(x){return x.cobrar;}).length; M.reclamos=(M.reclamos||[]).concat([a.p_id==null?'todos':a.p_id]);
    return {reclamados:l.length,tokens:t,saldo:M.puntos[e.id]}; };
  R.log_visto=function(a){ quien(a); M.logrosVistos=M.logrosVistos.concat(a.p_ids); return null; };
  R.mis_top_visto=function(a){ quien(a); M.topVisto.push(a.p_id); return null; };
  // Comodines: comprar (se descuenta y queda activo), elegir el Mapa y marcar los avisos vistos
  R.com_comprar=function(a){ var e=quien(a), k=M.comodines.catalogo.find(function(x){return x.id===a.p_comodin;});
    if((M.puntos[e.id]||0)<k.puntos) throw {message:'Te faltan tokens'}; M.puntos[e.id]-=k.puntos; M.compras.push({id:k.id,datos:a.p_datos});
    if(k.efecto==='x2_hoy') M.comodines.activos.push({id:900,comodin:2,nombre:k.nombre,icono:k.icono,efecto:k.efecto,dias:1,empieza:false,ocupa:true});
    k.bloqueo='comprado'; M.comodines.semana++;
    return {id:900+M.compras.length,nombre:k.nombre,mensaje:k.efecto==='regalo'?'Le regalaste 3 tokens a Nami':'Vale hoy',puntos:M.puntos[e.id]}; };
  R.com_elegir_mapa=function(a){ quien(a); M.elegidos.push(a.p_catalogo); var o=M.comodines.mapa.opciones.find(function(x){return x.id===a.p_catalogo;});
    M.misiones[1].texto=o.texto; M.misiones[1].origen='mapa'; M.comodines.mapa=null; return {texto:o.texto}; };
  R.com_visto=function(a){ quien(a); M.vistosCom=M.vistosCom.concat(a.p_ids); M.comodines.avisos=M.comodines.avisos.filter(function(x){return a.p_ids.indexOf(x.id)<0;}); return null; };
  var MONTOS=[0,12,30,0,18,0,45,22,0,15,60,0,8,25], CANT=[0,1,3,0,2,0,4,2,0,1,5,0,1,2];
  R.mis_ventas=function(a){ quien(a); M.ventasPedidas=(M.ventasPedidas||0)+1;
    if(M.ventasFalla){ M.ventasFalla=false; throw {message:'Sin conexión'}; }
    var dias=MONTOS.map(function(m,i){ return {fecha:new Date(Date.UTC(2026,10,11+i)).toISOString().slice(0,10),monto:m,comandas:CANT[i]}; });
    return {fecha:'2026-11-24',lunes:'2026-11-23',mes:'2026-11-01',hoy:{monto:25,comandas:2,platos:5},semana:{monto:33,comandas:3},
      semana_pasada:{monto:40,comandas:4},mes_total:{monto:235,comandas:21,platos:48,dias:9},dias:dias,mejor_dia:{fecha:'2026-11-21',monto:60},
      platos_top:[{nombre:'Tonkotsu',qty:9,monto:135},{nombre:'Gyozas',qty:6,monto:36}],
      comandas:[{id:501,fecha:'2026-11-24',cerrada:'2026-11-24T18:40:00Z',mesa:'Tokio 7',numero:null,kind:'mesa',monto:15,platos:3,detalle:'Tonkotsu · Té Verde'},
                {id:502,fecha:'2026-11-24',cerrada:'2026-11-24T16:05:00Z',mesa:'Para llevar',numero:12,kind:'llevar',monto:10,platos:2,detalle:'2× Gyozas'},
                {id:480,fecha:'2026-11-23',cerrada:'2026-11-23T20:10:00Z',mesa:'Edo 3',numero:null,kind:'mesa',monto:8,platos:1,detalle:'Teuchi'}]}; };
  R.mis_marcar=function(a){ var e=quien(a); M.marcar.push({emp:e.id,saludo:a.p_saludo,logros:a.p_logros}); if(a.p_saludo) M.saludo[e.id]=true;
    if(a.p_logros) M.nuevos[e.id]=(M.nuevos[e.id]||[]).filter(function(x){return a.p_logros.indexOf(x.id)<0;}); return null; };
  // Compra directa: el premio queda entregado (en la base sale a cocina en Ref 0 y queda en el cierre de caja)
  R.tienda_canjear=function(a){ var e=quien(a), t=M.tienda.find(function(x){return x.id===a.p_item;}); if((M.puntos[e.id]||0)<t.puntos) throw {message:'Te faltan tokens'};
    M.puntos[e.id]-=t.puntos; var c={id:++M.seq,emp:e.id,quien:e.name,nombre:t.nombre,puntos:t.puntos,estado:'entregado',at:new Date().toISOString()}; M.canjes.push(c);
    return {id:c.id,nombre:t.nombre,order_id:900+c.id,puntos:M.puntos[e.id]}; };
})();`;
(async()=>{await new Promise(r=>srv.listen(8797,r));const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1280,height:800}})).newPage();
const err=[];p.on("pageerror",e=>err.push(e.message));p.on("dialog",d=>d.accept());
const menu=fs.readFileSync(path.join(ROOT,"data/menu.json"),"utf8");
await p.route("**/vendor/supabase-js-*/supabase.js",r=>r.fulfill({contentType:"application/javascript",body:"window.__MENU="+menu+";"+fs.readFileSync(path.join(ROOT,"pruebas-navegador/supabase-falso.js"),"utf8")+"\n"+FALSO_MIS}));
const pin=async c=>{for(const k of c)await p.click(`#pad [data-k="${k}"]`);};
const foto=async n=>{if(CAP)await p.screenshot({path:path.join(CAP,n)});};
const M=()=>p.evaluate(()=>window.__MIS);
try{
await p.goto("http://localhost:8797/pos.html");await p.fill("#devEmail","a@b.c");await p.fill("#devPass","x");await p.click("#device button");
// 1) La mesera entra: primero los avisos, después Shibu con sus 3 misiones
await pin("1111");await p.waitForSelector("#tablesView:not(.hidden)");await p.waitForTimeout(300);
if(await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
await p.waitForSelector("#shibuDlg[open]",{timeout:6000});await p.waitForTimeout(2200);
ok(await p.locator("#shibuBody .mis-card").count()===4&&/Tus misiones de hoy/.test(await p.textContent("#shibuBody")),"al entrar por primera vez en el día, Shibu la recibe con sus 3 misiones y la extra");
ok(await p.evaluate(()=>{const c=[...document.querySelectorAll("#shibuBody .mis-card")].pop();return c.classList.contains("n0")&&/Extra del día · 1(?!\d)/.test(c.textContent)&&!!c.querySelector(".pr-tok .tok")&&(c.querySelector(".pr-tok")||{}).title==="1 token"&&/Vende 3 artículos de la tienda del menú/.test(c.textContent)&&/1 de 3/.test(c.textContent);}),
  "la extra del día (la tienda del menú) va al final, con su token (el dibujo y el 1) y su avance");
const frase=await p.textContent("#shibuTxt");
const fr=JSON.parse(fs.readFileSync(path.join(ROOT,"data/shibu.json"),"utf8"));
ok(frase.length>5&&fr.manana.concat(fr.manana_fuerte).map(x=>x.replace(/\bnovata\b/gi,"Mesera")).indexOf(frase)>=0&&!/novata/i.test(frase),
  "la frase sale de data/shibu.json, letra por letra, y con el nivel 1 Shibu le dice su nombre en vez de «novata» («"+frase+"»)");
ok(/Ref 14,50 de Ref 18,00/.test(await p.textContent("#shibuBody"))&&/1 de 3/.test(await p.textContent("#shibuBody"))&&/Equipo/.test(await p.textContent("#shibuBody")),
  "cada misión muestra su avance (en Ref cuando es plata) y cuáles son de equipo");
ok(await p.evaluate(()=>document.querySelector("#shibuBody .mis-card .mis-barra i").style.width)==="33%","las barras de la bienvenida se llenan hasta su avance (1 de 3 = 33 %)");
// La pose que Edgar eligió para cada frase (data/shibu.json → poses_frases, en el orden de las frases)
const poseDe=(k,t)=>{const i=fr[k].map(x=>x.replace(/\bnovata\b/gi,"Mesera")).indexOf(t);return i<0?null:(fr.poses_frases[k]||[])[i]||null;};
const poseVista=sel=>p.evaluate(s=>{const top=document.querySelector(s),c=top&&top.firstElementChild;if(!c)return null;
  if(c.classList.contains("shibu-cara"))return "cara";const i=c.querySelector("img");return i&&i.complete&&i.naturalWidth>0?(i.getAttribute("src").match(/([a-z0-9-]+)\.webp$/)||[])[1]:null;},sel);
const poseB=poseDe("manana",frase)||poseDe("manana_fuerte",frase);
await p.waitForFunction(()=>{const i=document.querySelector("#shibuBody .shibu-top img");return !i||(i.complete&&i.naturalWidth>0);},null,{timeout:4000}).catch(()=>{});
ok(!!poseB&&await poseVista("#shibuBody .shibu-top")===poseB&&await p.evaluate(()=>document.querySelector("#shibuBody .shibu-top > :first-child + .shibu-dice .shibu-globo")!=null),
  "en la bienvenida Shibu sale con la pose que Edgar eligió para esa frase («"+poseB+"») y su globo al lado");
ok(await p.evaluate(()=>{const d=document.getElementById("shibuDlg").getBoundingClientRect(),b=document.getElementById("shibuOk").getBoundingClientRect(),t=document.querySelector("#shibuBody .shibu-top > :first-child").getBoundingClientRect();
    return b.bottom<=d.bottom&&b.top>=d.top&&t.top>=d.top&&document.activeElement===document.getElementById("shibuOk");}),
  "Shibu y el botón «¡A trabajar!» se ven enteros (si las misiones no caben, se desplazan adentro) y el botón queda listo para tocar");
ok(/✨\s*61\s*de experiencia/.test(await p.textContent("#shibuBody .shibu-estrellas"))&&/este mes \+19/.test(await p.textContent("#shibuBody .shibu-estrellas"))&&/Nivel 1 · Debut/.test(await p.textContent("#shibuBody .shibu-estrellas")),
  "la bienvenida dice su experiencia, la del mes y su nivel (Nivel 1 · Debut; Parte 8)");
await foto("bienvenida.png");
await p.click("#shibuOk");await p.waitForTimeout(300);
ok((await M()).marcar.some(x=>x.emp===1&&x.saludo===true),"al cerrar, la base anota que ya la saludó hoy");
ok(await p.isVisible("#btnShibu")&&/Mi perfil/.test(await p.textContent("#btnShibu"))&&/★ 0\/4/.test(await p.textContent("#btnShibu"))&&(await p.textContent("#btnShibu .chip-pts")).trim()==="8",
  "arriba, en la barra principal, queda el botón «Mi perfil» con su avance y sus tokens");
// 2) Al cumplir una misión, Shibu celebra (una sola vez)
await p.evaluate(()=>{window.__MIS.misiones[0].hecha=true;window.__MIS.misiones[0].actual=3;window.__MIS.nuevos[1]=[{id:9,nivel:1,texto:'Vende 3 postres',puntos:1}];window.__MIS.puntos[1]=9;});
await p.evaluate(()=>shibuPoll(false));await p.waitForSelector("#shibuDlg[open] .shibu-fiesta",{timeout:4000});await p.waitForTimeout(1600);
ok(/¡Misión cumplida!/.test(await p.textContent("#shibuBody"))&&/^\s*\+1\s*token\s*$/.test(await p.textContent(".fiesta-premio")),"al cumplir una misión sale Shibu celebrando con sus tokens (ya no da ficha: una sola moneda, 6/12)");
const misionOk=fr.mision.map(x=>x.replace(/\bnovata\b/gi,"Mesera"));
await p.waitForFunction(l=>l.indexOf(document.getElementById("shibuTxt").textContent)>=0,misionOk,{timeout:20000}).catch(()=>{});   // la escribe letra por letra
ok(misionOk.indexOf(await p.textContent("#shibuTxt"))>=0,"la frase de la celebración también sale del archivo de frases");
ok(await p.locator("#shibuBody .mis-card.fiesta .mis-sello.cae").count()===1&&/シブ\s*CUMPLIDA/.test(await p.textContent("#shibuBody .mis-sello"))&&/Vende 3 postres/.test(await p.textContent("#shibuBody .mis-card.fiesta")),
  "en la celebración cae el sello de Shibu («シブ CUMPLIDA») sobre la tarjeta de la misión");
ok((await p.textContent("#btnShibu .chip-pts")).trim()==="8","mientras celebra, la chapita sigue en 8 tokens (los nuevos llegan volando)");
const fraseM=await p.textContent("#shibuTxt"),poseM=poseDe("mision",fraseM);
await p.waitForFunction(()=>{const i=document.querySelector("#shibuBody .shibu-top img");return !i||(i.complete&&i.naturalWidth>0);},null,{timeout:4000}).catch(()=>{});
ok(!!poseM&&await poseVista("#shibuBody .shibu-top")===poseM,"al cumplir una misión, Shibu sale con la pose elegida para esa frase («"+poseM+"»)");
await foto("celebracion.png");
await p.click("#shibuOk");await p.waitForTimeout(250);
ok(await p.locator(".shibu-moneda").count()>=2,"al seguir, las monedas salen volando hacia la chapita ("+(await p.locator(".shibu-moneda").count())+")");
await p.waitForTimeout(2200);
ok((await p.textContent("#btnShibu .chip-pts")).trim()==="9"&&await p.locator(".shibu-moneda").count()===0,"cuando llegan, la chapita sube contando hasta 9 tokens");
ok((await M()).marcar.some(x=>x.emp===1&&x.logros&&x.logros[0]===9)&&/★ 1\/4/.test(await p.textContent("#btnShibu")),"la celebración se marca como vista y la chapita sube a 1/4");
await p.evaluate(()=>shibuPoll(false));await p.waitForTimeout(400);
ok(!(await p.isVisible("#shibuDlg")),"no vuelve a celebrar la misma misión");
await p.evaluate(()=>{window.__MIS.misiones[3].actual=2;window.__MIS.misiones[2].actual=320;});
await p.evaluate(()=>shibuPoll(false));await p.waitForSelector(".shibu-aviso",{timeout:4000});await p.waitForTimeout(1400);
ok(await p.locator(".shibu-aviso").count()===1&&/Vende 3 artículos de la tienda del menú/.test(await p.textContent(".shibu-aviso"))&&/2 de 3/.test(await p.textContent(".shibu-aviso"))
  &&await p.evaluate(()=>document.querySelector(".shibu-aviso .sa-barra i").style.width)==="67%","al avanzar una misión sale un aviso chico («2 de 3») sin abrir ventanas; la de equipo, que subió poco, no avisa");
await foto("aviso.png");
await p.waitForTimeout(5000);
ok(await p.locator(".shibu-aviso").count()===0,"el aviso se va solo");
// 3) Mi perfil: pantalla completa con su carnet y las secciones Hoy, Mis ventas, Top maid, Logros (Edgar, 3/12) y Expendedora
await p.click("#btnShibu");await p.waitForSelector("#perfilDlg[open]");await p.waitForTimeout(900);
ok(await p.evaluate(()=>{const d=document.getElementById("perfilDlg").getBoundingClientRect();return d.width>=1270&&d.height>=790;})
  &&(await p.$$eval("#perfilLado .hub-tab .ht-txt b",l=>l.map(x=>x.textContent))).join(",")==="Hoy,Mis ventas,Top maid,Logros,Expendedora",
  "«Mi perfil» cubre la pantalla y tiene sus secciones: Hoy, Mis ventas, Top maid, Logros y Expendedora (sin «Jugar»: los juegos se abren con las fichas de póker, Parte 4)");
// (Edgar, 13/12: el carnet compacto) solo el nombre, los tokens y la barra de experiencia con sus números (Parte 8)
ok(/^Mesera$/.test((await p.textContent("#perfilLado .carnet-nombre")).trim())&&!/Top maid|MAID|ICHIRAKU/.test(await p.textContent("#perfilLado .carnet"))&&/9\s*tokens/.test(await p.textContent("#perfilLado .perfil-saldos"))
  &&!/ficha/i.test(await p.textContent("#perfilLado .perfil-saldos"))&&!(await p.$("#perfilJugar")),
  "el carnet compacto muestra el nombre y los tokens (sin fichas, sin el puesto ni la cinta), y ya no hay botón «Jugar»");
ok(await p.evaluate(()=>document.querySelector("#perfilLado .carnet").classList.contains("marco-bronce"))&&/^61\/150\s*XP$/.test((await p.textContent("#perfilLado .ce-num")).trim())
  &&(await p.textContent("#perfilLado .ce-nv")).trim()==="Nv 1"
  &&!/este mes|Faltan|Nivel|estrellas/.test(await p.textContent("#perfilLado .carnet"))
  &&await p.evaluate(()=>document.querySelector("#perfilLado .ce-barra i").style.width)==="41%",
  "con nivel 1 el carnet tiene marco bronce, «Nv 1» y la barra con sus números «61/150 XP» (41 %), sin «este mes» ni «Faltan…»");
ok(await p.evaluate(()=>document.querySelector('#perfilLado [data-hub="hoy"]').classList.contains("on"))&&await p.locator("#perfilBody .mis-card").count()===4
  &&!(await p.$("#perfilBody .hub-atajo"))&&await p.isVisible('#perfilLado [data-hub="tienda"]')&&!(await p.$("#perfilJugar2")),
  "abre en «Hoy»: solo sus misiones, sin botones abajo (la Expendedora está en el menú; Edgar, 14/12)");
await foto("perfil-hoy.png");
// Mis ventas
await p.click('#perfilLado [data-hub="ventas"]');await p.waitForSelector("#perfilBody .vt-kpis");await p.waitForTimeout(300);
ok(/Ref 25,00/.test(await p.textContent("#perfilBody .vt-kpi.hoy"))&&/2 comandas · 5 platos/.test(await p.textContent("#perfilBody .vt-kpi.hoy"))
  &&/La semana pasada a esta altura: Ref 40,00/.test(await p.textContent("#perfilBody .vt-kpi.sem"))
  &&/Noviembre/.test(await p.textContent("#perfilBody .vt-kpi.mes"))&&/Ref 235,00/.test(await p.textContent("#perfilBody .vt-kpi.mes"))
  &&/21 comandas en 9 días/.test(await p.textContent("#perfilBody .vt-kpi.mes"))&&/Tu mejor día: sáb 21 · Ref 60,00/.test(await p.textContent("#perfilBody .vt-kpi.mes")),
  "«Mis ventas» muestra hoy, la semana (con la semana pasada a esta altura) y el mes con su mejor día");
ok(await p.evaluate(()=>{const b=[...document.querySelectorAll("#perfilBody .vt-dia")];if(b.length!==14)return false;
    const hoy=b[13],max=b[10],cero=b[0];
    return hoy.classList.contains("hoy")&&/Ref 25/.test(hoy.querySelector(".vt-val").textContent)&&/Ref 60/.test(max.querySelector(".vt-val").textContent)
      &&cero.classList.contains("cero")&&cero.querySelector("i").offsetHeight===0&&max.querySelector("i").offsetHeight>hoy.querySelector("i").offsetHeight
      &&b.filter(x=>x.querySelector(".vt-val")).length===2;}),
  "las barras de los 14 días: la más alta y la de hoy llevan su monto; los días sin ventas no tienen barra");
await p.hover("#perfilBody .vt-dia:nth-child(11)");await p.waitForTimeout(150);
ok(await p.isVisible("#vtTip")&&(await p.textContent("#vtTip"))==="Sábado 21 · Ref 60,00 · 5 comandas","al pasar por una barra sale su globito: «"+(await p.textContent("#vtTip"))+"»");
ok(await p.evaluate(()=>{const t=[...document.querySelectorAll("#perfilBody .vt-dia-tit")].map(x=>x.textContent);const li=[...document.querySelectorAll("#perfilBody .vt-coms li")].map(x=>x.textContent);
    return t.length===2&&/^Hoy\s*Ref 25,00$/.test(t[0])&&/^Ayer\s*Ref 8,00$/.test(t[1])&&/Tokio 7\s*Tonkotsu · Té Verde\s*Ref 15,00/.test(li[0])&&/Para llevar #12\s*2× Gyozas/.test(li[1]);}),
  "sus comandas van por día (Hoy, Ayer) con la mesa o «Para llevar #12», lo que llevaban y su total");
ok(/1\s*Tonkotsu\s*9\s*Ref 135,00/.test(await p.textContent("#perfilBody .vt-top li:first-child"))&&await p.evaluate(()=>document.querySelector("#perfilBody .vt-top li:nth-child(2) .vt-plato i").style.width)==="67%"
  &&/Ref 25,00 hoy/.test(await p.textContent('#perfilLado [data-hub="ventas"]')),"«Lo que más vendes» con barras, y la sección dice cuánto lleva hoy");
await foto("perfil-ventas.png");
// Sin conexión: avisa y deja reintentar
await p.evaluate(()=>{window.__MIS.ventasFalla=true;HUB.ventas=null;HUB.ventasAt=0;});
await p.click('#perfilLado [data-hub="hoy"]');await p.click('#perfilLado [data-hub="ventas"]');await p.waitForSelector("#hubReintentar",{timeout:4000});
ok(/No se pudieron cargar tus ventas/.test(await p.textContent("#perfilBody"))&&/Sin conexión/.test(await p.textContent("#perfilBody")),"si no hay conexión, «Mis ventas» lo dice y ofrece «Reintentar»");
await p.click("#hubReintentar");await p.waitForSelector("#perfilBody .vt-kpis",{timeout:4000});
ok(/Ref 25,00/.test(await p.textContent("#perfilBody .vt-kpi.hoy")),"al reintentar, salen sus ventas");
// Top maid
await p.click('#perfilLado [data-hub="top"]');await p.waitForTimeout(700);
// (Parte 5; Edgar, 13/12: «B · Arcade») La tabla de récords de una máquina arcade: todas en la misma tabla
ok(await p.evaluate(()=>{
    const s=document.querySelector("#perfilBody .tp-arc"); if(!s) return false;
    const filas=[...s.querySelectorAll(".tp-fila")].map(f=>f.querySelector(".tp-rank").textContent+" "+f.querySelector(".tp-nom b").textContent);
    return /HIGH SCORE\s*NOVIEMBRE/.test(s.querySelector(".tp-arc-tit").textContent)&&filas.join(",")==="1ST SAKURA,2ND MESERA,3RD HANA,4TH YUMI"
      &&!!s.querySelector(".tp-fila.f1")&&!!s.querySelector(".tp-fila.f2")&&!!s.querySelector(".tp-fila.f3")
      &&s.querySelectorAll(".tp-fila.yo").length===1&&/◀ TÚ/.test(s.querySelector(".tp-fila.yo").textContent)&&/MESERA/.test(s.querySelector(".tp-fila.yo").textContent)
      &&/1\.ª Sakura con 34 tokens/.test(s.getAttribute("aria-label"))&&/4\.ª Yumi con 9 tokens/.test(s.getAttribute("aria-label"));}),
  "el Top maid es la tabla de récords arcade: HIGH SCORE con el mes, cada maid en su fila (1ST, 2ND, 3RD en oro, plata y bronce, y 4TH) y «◀ TÚ» en la suya");
ok(await p.evaluate(()=>[...document.querySelectorAll("#perfilBody .tp-fila")].map(f=>[".tp-pts",".tp-est",".tp-lgs"].map(c=>f.querySelector(c).textContent).join("/")).join("|"))==="34/12/12|20/7/3|18/3/5|9/1/2",
  "cada fila muestra sus tokens, sus estrellas y sus logros");
ok(/Top maid de octubre:\s*Sakura/.test(await p.textContent("#perfilBody .olimpo-campeona"))&&/\+10 TOKENS PARA LA 1\.ª AL CERRAR EL MES/.test(await p.textContent("#perfilBody .tp-arc-pie"))
  &&/la 1\.ª \+10 tokens; la 2\.ª \+6 y la 3\.ª \+3 \(si empatan/.test(await p.textContent("#perfilBody .olimpo-caja")),
  "abajo, la Top maid del mes pasado y el premio de fin de mes");
await foto("top-maid.png");
// 4) La Expendedora, dentro de Mi perfil
await p.click('#perfilLado [data-hub="tienda"]');await p.waitForSelector("#perfilBody .vm");await p.waitForTimeout(700);
// (Edgar, 9/12: la máquina ocupa todo el ancho; «Cerrar» queda encima del letrero, nunca sobre el vidrio, y se puede tocar)
ok(await p.isVisible("#perfilDlg")&&await p.evaluate(()=>{const v=document.querySelector("#perfilBody .vm").getBoundingClientRect(),q=document.getElementById("perfilBody").getBoundingClientRect(),
    c=document.getElementById("perfilClose").getBoundingClientRect(),g=document.getElementById("vmVidrio").getBoundingClientRect(),
    e=document.elementFromPoint(c.left+c.width/2,c.top+c.height/2);
    return v.left>=q.left&&v.right<=q.right&&v.bottom<=q.bottom+1&&(g.top>=c.bottom-1||g.right<=c.left)&&!!e&&!!e.closest("#perfilClose");}),
  "la máquina expendedora vive en su sección de Mi perfil, entera; «Cerrar» se puede tocar y no tapa el vidrio");
ok(await p.locator("#vmSlots .vm-slot[data-i]:not(.com):not(.drp)").count()===5&&await p.locator("#vmSlots .vm-slot.vacio").count()===1
  &&/Pronto/.test(await p.textContent("#vmSlots .vm-slot.vacio"))&&await p.locator("#vmSlots .vm-slot.com").count()===3
  &&await p.locator('#vmSlots .vm-slot img[src="assets/dishes/taiyaki.webp"]').count()===1&&/9/.test(await p.textContent("#vmSaldo")),
  "en el vidrio están los 5 premios con su foto en los estantes A y B (la casilla que sobra dice «Pronto») y debajo los 3 objetos; la pantalla muestra el saldo");
ok(/^Quedan 4$/.test(await p.textContent('#vmSlots .vm-slot[data-i="2"] .vm-quedan'))&&/¡Quedan 2!/.test(await p.textContent('#vmSlots .vm-slot[data-i="3"] .vm-quedan.poco'))
  &&await p.locator('#vmSlots .vm-slot[data-i="0"] .vm-quedan').count()===0,"los premios que rotan dicen cuántos quedan esta semana (en rojo si quedan 2 o menos); los fijos no");
ok(/PREMIUM/.test(await p.textContent('#vmSlots .vm-slot[data-i="4"] .vm-cinta-premium'))&&/🔒 Nivel 2/.test(await p.textContent('#vmSlots .vm-slot[data-i="4"] .vm-bloq'))
  &&await p.evaluate(()=>document.querySelector('#vmSlots .vm-slot[data-i="4"]').classList.contains("b-nivel")),"la ventana premium lleva su cinta y el candado «Nivel 2»");
await p.click('#vmSlots .vm-slot[data-i="4"]');await p.waitForTimeout(200);
ok(/B2 · MILK TEA · SE ABRE CON EL NIVEL 2 \(150 DE EXPERIENCIA\)/.test(await p.textContent("#vmMsg"))&&await p.isDisabled("#vmComprar"),
  "al elegir la premium, la pantalla dice que se abre con el nivel 2 (150 de experiencia) y el botón no se prende");
await p.click('#vmSlots .vm-slot[data-i="2"]');await p.waitForTimeout(200);
ok(/TE FALTAN 1 TOKEN\b/.test(await p.textContent("#vmMsg"))&&await p.isDisabled("#vmComprar"),"si elige algo que no le alcanza, la pantalla dice cuánto le falta y el botón no se prende");
await p.click('#vmSlots .vm-slot[data-i="1"]');await p.waitForTimeout(200);
ok(/A2 · TAIYAKI · 7 TOKENS/.test(await p.textContent("#vmMsg"))&&await p.isEnabled("#vmComprar")&&await p.evaluate(()=>document.querySelector('#vmSlots .vm-slot[data-i="1"]').classList.contains("sel")),
  "al tocar el Taiyaki (A2) se marca en el vidrio, su globo sale al lado y el botón MANTÉN se prende");
await foto("maquina.png");
let dialogos=0;p.on("dialog",()=>{dialogos++;});
await p.click("#vmComprar");await p.waitForTimeout(300);
ok((await M()).canjes.length===0&&/MANTÉN HASTA QUE SE LLENE/.test(await p.textContent("#vmMsg")),"un toque no compra: la pantalla dice «Mantén hasta que se llene»");
await p.hover("#vmComprar");await p.mouse.down();await p.waitForTimeout(600);
ok(await p.evaluate(()=>document.getElementById("vmComprar").classList.contains("cargando")),"al mantenerlo presionado, el anillo del botón se va llenando");
await p.waitForTimeout(900);await p.mouse.up();
await p.waitForTimeout(250);await p.click('#perfilLado [data-hub="hoy"]');await p.waitForTimeout(100);
ok(await p.evaluate(()=>HUB.tab==="tienda"&&!!document.querySelector("#perfilBody .vm")),"mientras cae el premio no se cambia de sección");
await p.waitForSelector("#vmHueco .vm-premio img",{timeout:6000});await p.waitForTimeout(1200);
ok(dialogos===0&&(await M()).canjes.length===1&&(await M()).canjes[0].estado==="entregado","la compra se hace manteniendo presionado (sin preguntas del navegador) y el premio sale a cocina");
ok(await p.locator('#vmHueco .vm-premio img[src="assets/dishes/taiyaki.webp"]').count()===1&&/¡LISTO! TAIYAKI VA A COCINA/.test(await p.textContent("#vmMsg"))
  &&/2/.test(await p.textContent("#vmSaldo"))&&/Taiyaki/.test(await p.textContent("#vmRecibo")),
  "el Taiyaki cae a la bandeja, la pantalla dice que va a cocina, el saldo baja a 2 y sale en el recibo");
const canjeOk=fr.canje_aprobado.map(x=>x.replace(/\bnovata\b/gi,"Mesera"));
await p.waitForFunction(l=>l.indexOf(document.getElementById("vmGlobo").textContent)>=0,canjeOk,{timeout:20000}).catch(()=>{});   // la escribe letra por letra
ok(canjeOk.indexOf(await p.textContent("#vmGlobo"))>=0,"Shibu lo entrega con una frase de data/shibu.json: «"+(await p.textContent("#vmGlobo"))+"»");
ok(/2\s*tokens/.test(await p.textContent("#perfilLado .perfil-saldos"))&&/2 tokens/.test(await p.textContent('#perfilLado [data-hub="tienda"]')),"el carnet se pone al día: le quedan 2 tokens");
await foto("premio.png");
ok(/MIS PREMIOS/.test(await p.textContent("#vmRecibo"))&&/Taiyaki\s*7 tokens · A cocina/.test(await p.textContent("#vmRecibo")),"en la máquina, «Mis premios» dice que el Taiyaki va a cocina");
await p.click('#perfilLado [data-hub="hoy"]');await p.waitForTimeout(300);
ok(!/Mis premios/.test(await p.textContent("#perfilBody")),"«Hoy» ya no repite «Mis premios» (Edgar, 14/12: solo las misiones)");
await p.click("#perfilClose");await p.waitForTimeout(200);
ok(!(await p.isVisible("#perfilDlg")),"«Cerrar» cierra Mi perfil");
// 5) Al empezar el mes, la Top maid del mes pasado recibe su premio: su estatua y los puntos volando a la chapita
await p.evaluate(()=>{window.__MIS.top={id:77,mes:'2026-10-01',puesto:1,puntos:10};window.__MIS.puntos[1]+=10;});
await p.evaluate(()=>shibuPoll(false));await p.waitForSelector("#shibuDlg[open] .olimpo-estatua",{timeout:5000});await p.waitForTimeout(1500);
ok(/¡Fuiste la Top maid de octubre!/.test(await p.textContent("#shibuBody"))&&/\+10\s*tokens para la tienda/.test(await p.textContent("#shibuBody .fiesta-premio"))
  &&(await p.textContent("#btnShibu .chip-pts")).trim()==="2","la Top maid ve su estatua de oro con su premio de +10 tokens (la chapita espera)");
await foto("premio-del-mes.png");
await p.click("#shibuOk");await p.waitForTimeout(2600);
ok((await M()).topVisto.indexOf(77)>=0&&(await p.textContent("#btnShibu .chip-pts")).trim()==="12","al seguir, el premio queda visto y la chapita sube contando hasta 12 tokens");
await p.evaluate(()=>shibuPoll(false));await p.waitForTimeout(500);
ok(!(await p.isVisible("#shibuDlg")),"el premio del mes no se vuelve a celebrar");
// 6) Comodines (Edgar, 25/11): misiones de pergamino y sorpresa, lo que suman, el Mapa, los avisos, la máquina de comodines
await p.evaluate(()=>{const M=window.__MIS;
  M.misiones.splice(3,0,{nivel:1,slot:11,origen:'extra_facil',texto:'Vende 2 bebidas',puntos:1,tipo:'unidades',actual:0,meta:2,hecha:false,efecto:{mult:2,mas:0,campanita:false}},
                        {nivel:2,slot:15,origen:'sorpresa',sorpresa:true,texto:'Vende 3 postres',puntos:4,tipo:'unidades',actual:1,meta:3,hecha:false,efecto:{mult:1,mas:0,campanita:true}});
  M.misiones.forEach(function(x,i){ if(x.slot==null) x.slot=x.extra?0:x.nivel; });
  M.misiones[1].efecto={mult:2,mas:1,campanita:false};
  M.comodines.activos=[{id:801,comodin:1,nombre:'Diadema dorada',icono:'👑',efecto:'x2_todo',dias:5,empieza:false,ocupa:true}];
  M.comodines.insignias=['ramen'];M.coronaSakura=true;
  M.comodines.mapa={compra:77,actual:'Comanda promedio de $18 o más (mínimo 8 comandas)',hecha:false,
    opciones:[{id:301,texto:'Vende 6 Gyozas'},{id:302,texto:'Vende 4 postres en una comanda'},{id:303,texto:'Registra 3 clientes nuevos'}]};
  M.comodines.avisos=[{id:501,icono:'🎁',texto:'Nami te regaló 3 tokens'}];});
await p.evaluate(()=>shibuPoll(false));await p.waitForSelector(".shibu-aviso.com",{timeout:4000});await p.waitForTimeout(400);
ok(/Nami te regaló 3 tokens/.test(await p.textContent(".shibu-aviso.com"))&&(await M()).vistosCom.indexOf(501)>=0,"le llega el aviso del regalo de una compañera (una vez) y queda visto");
await p.click("#btnShibu");await p.waitForSelector("#perfilDlg[open]");await p.waitForTimeout(700);
ok(await p.evaluate(()=>{const c=[...document.querySelectorAll("#perfilBody .mis-card")];const per=c.find(x=>/Vende 2 bebidas/.test(x.textContent)),sor=c.find(x=>/🥠/.test(x.textContent));
    return c.length===6&&per&&/🗒️ Libreta de pedidos/.test(per.textContent)&&per.classList.contains("propia")&&/×2/.test(per.querySelector(".mis-com").textContent)
      &&sor&&(sor.querySelector(".pr-tok b")||{}).textContent==="?"&&(sor.querySelector(".pr-tok")||{}).title==="Tokens sorpresa"&&/🥠 Galleta de la fortuna/.test(sor.textContent)&&/🔔 ×3 a la próxima/.test(sor.textContent)
      &&/×2 \+1/.test(c[1].querySelector(".mis-com").textContent);}),
  "en «Hoy» salen sus misiones de la Libreta de pedidos y de la Galleta de la fortuna (con el token y «?», cada una con el nombre de su carta), y lo que suman sus cartas: ×2, +1 y la Campana");
// (Edgar, 14/12: en «Hoy» solo las misiones; lo comprado se ve en la mochila)
ok(!/Tus potenciadores/.test(await p.textContent("#perfilBody"))&&!(await p.locator("#perfilBody .hub-com:not(.hub-retos)").count())
  &&!(await p.$("#perfilBody .hub-atajo")),"«Hoy» ya no lista los potenciadores (están en la mochila) ni tiene botones abajo");
ok(await p.locator("#perfilBody .mapa-box .mapa-op").count()===4&&/La de hoy: Comanda promedio/.test(await p.textContent("#perfilBody .mapa-box")),
  "con la Carta del menú elige su misión del día entre 3 (o se queda con la suya)");
await foto("comodines-hoy.png");
await p.click('#perfilBody .mapa-op[data-mapa="302"]');await p.waitForTimeout(900);
ok((await M()).elegidos[0]===302&&await p.locator("#perfilBody .mapa-box").count()===0&&/Vende 4 postres en una comanda/.test(await p.textContent("#perfilBody .mis-card:nth-child(2)"))
  &&/📋 De la carta del menú/.test(await p.textContent("#perfilBody .mis-card:nth-child(2)")),"al elegir, esa es su misión de hoy y la carta se va");
ok(/🍜/.test(await p.textContent("#perfilLado .carnet-insignias")),"el carnet muestra su insignia de honor");
await p.click('#perfilLado [data-hub="top"]');await p.waitForTimeout(500);
ok(/👑\s*SAKURA/.test(await p.evaluate(()=>(document.querySelector("#perfilBody .tp-fila.f1 .tp-nom")||{}).textContent||"")),"en el Top maid, la de nivel Leyenda lleva corona");
await foto("comodines-corona.png");
// La máquina de comodines
await p.click('#perfilLado [data-hub="hoy"]');await p.waitForTimeout(300);
// (sin los botones de «Hoy», el espacio libre de potenciador de la mochila abre la máquina en los potenciadores: VM.modo)
await p.evaluate(()=>{VM.modo="comodines";});await p.click('#perfilLado [data-hub="tienda"]');await p.waitForSelector("#perfilBody .vm");await p.waitForTimeout(600);
ok(await p.evaluate(()=>{const t=document.querySelector('#vmSlots [data-fila="objetos"]').getBoundingClientRect(),v=document.getElementById("vmSlots").getBoundingClientRect();
    return t.top>=v.top-1&&t.bottom<=v.bottom+1;})   // el vidrio bajó hasta la fila de los potenciadores
  &&/C · Potenciadores/.test(await p.textContent('#vmSlots [data-fila="objetos"]'))
  &&await p.locator("#vmSlots .vm-slot.com").count()===3&&/🔒 Nivel 3/.test(await p.textContent('#vmSlots .vm-slot[data-i="7"] .vm-bloq'))
  &&/ESPACIOS DE POTENCIADOR/.test(await p.textContent("#vmRecibo")),
  "la máquina abre en la fila de los potenciadores: sus 3 del día (el de nivel 3 con candado) y sus espacios de potenciador en el recibo");
await p.waitForFunction(()=>/máximo ×3\.$/.test(document.getElementById("vmGlobo").textContent),null,{timeout:20000}).catch(()=>{});   // la escribe letra por letra
// (Edgar, 16/12: se compran sin límite y el tope escondido de cada día no se dice: el globo ya no habla de «por semana»)
ok(/Hoy te salieron estos 3 potenciadores; (mañana|con «Cambiar») salen otros\. Tienes 3 espacios de potenciador\. Juntas, una misión vale como máximo ×3\./.test(await p.textContent("#vmGlobo"))
  && !/por semana|llevas|al día|10/.test(await p.textContent("#vmGlobo")),
  "Shibu explica los potenciadores del día y las reglas de los espacios de potenciador, sin topes de compra");
await p.click('#vmSlots .vm-slot[data-i="6"]');await p.waitForTimeout(250);
ok(/C1 · TAZA DE SHIBU · 3 TOKENS/.test(await p.textContent("#vmMsg"))&&await p.isEnabled("#vmComprar")&&await p.isHidden("#vmElige"),"al elegir la Taza la pantalla dice su precio y el botón se prende");
ok(/Qué hace: Duplica los tokens de tus misiones de hoy/.test(await p.textContent("#vmInfo"))&&!/No vence|Espacios de potenciador:|como máximo/.test(await p.textContent("#vmInfo"))
  &&/MANTÉN\s*para comprar/.test(await p.textContent("#vmPop"))&&await p.isVisible("#vmInfo"),
  "al tocar la carta, su globo dice solo qué hace (Edgar, 13/12: sin cuánto dura ni los espacios), con el botón MANTÉN para comprarla");
ok(await p.evaluate(()=>{const c=document.querySelector('#vmSlots .vm-slot[data-i="6"]'),a=c.querySelector(".vm-prod .vm-obj");
    return c.classList.contains("v3")&&!!a&&(a.children.length>0||!!a.textContent.trim())&&/Taza de Shibu/.test(c.querySelector(".vm-nombre").textContent)&&!c.querySelector(".cc-texto");}),
  "cada potenciador va como lo demás de la máquina (Parte 5): su dibujo grande y su nombre; lo que hace se lee al tocarlo (Edgar, 9/12)");
await foto("comodines-maquina.png");
await p.hover("#vmComprar");await p.mouse.down();await p.waitForTimeout(1500);await p.mouse.up();
await p.waitForSelector("#vmHueco .vm-premio .cc-mini",{timeout:6000});await p.waitForTimeout(800);
ok((await M()).compras[0].id===2&&JSON.stringify((await M()).compras[0].datos)==="{}"&&/¡LISTO! TAZA DE SHIBU/.test(await p.textContent("#vmMsg"))
  &&/Taza de Shibu/.test(await p.textContent("#vmRecibo")),"manteniendo el botón compra la Taza: la carta cae a la bandeja y queda en «Mis comodines»");
ok(/✓ Comprado/.test(await p.textContent('#vmSlots .vm-slot[data-i="6"] .vm-bloq'))&&await p.evaluate(()=>document.querySelector('#vmSlots .vm-slot[data-i="6"]').classList.contains("b-comprado")),
  "la Taza queda «Comprado» en su lugar hasta mañana");
await p.click('#vmSlots .vm-slot[data-i="8"]');await p.waitForTimeout(250);
ok(await p.isVisible("#vmElige")&&/¿A quién le regalas\?/.test(await p.textContent("#vmElige"))&&await p.locator("#vmElige button").count()===2&&await p.isDisabled("#vmComprar"),
  "el Regalo pregunta a quién (sus compañeras) y el botón espera la respuesta");
await p.click('#vmElige button[data-v="2"]');await p.waitForTimeout(150);
ok(await p.isEnabled("#vmComprar")&&await p.evaluate(()=>document.querySelector('#vmElige button[data-v="2"]').classList.contains("on")),"al elegir a Nami se prende el botón");
ok(/Qué hace: Le regalas 3 tokens a otra maid/.test(await p.textContent("#vmInfo"))&&!/Elige abajo/.test(await p.textContent("#vmInfo")),"con Nami elegida, el globo ya no pide elegir: se puede comprar");
await foto("comodines-regalo.png");
await p.hover("#vmComprar");await p.mouse.down();await p.waitForTimeout(1500);await p.mouse.up();await p.waitForTimeout(2500);
ok((await M()).compras[1].id===22&&(await M()).compras[1].datos.para===2,"el Regalo se compra para Nami");
ok(await p.isHidden("#vmModos")&&await p.locator('#vmSlots .vm-slot img[src="assets/dishes/taiyaki.webp"]').count()===1,"ya no hay pestañas: la comida sigue en el mismo vidrio, arriba de los objetos");
await p.click('#perfilLado [data-hub="hoy"]');await p.waitForTimeout(300);
await p.click('#perfilLado [data-hub="tienda"]');await p.waitForSelector("#perfilBody .vm");await p.waitForTimeout(400);
ok(await p.evaluate(()=>VM.modo==="premios"&&document.getElementById("vmSlots").scrollTop===0),
  "la Expendedora del menú abre siempre la máquina arriba, en la comida");
await p.click("#perfilClose");await p.waitForTimeout(200);
// Celebración con lo que sumaron los comodines
await p.evaluate(()=>{const M=window.__MIS;M.nuevos[1]=[{id:12,nivel:1,slot:11,texto:'Vende 2 bebidas',puntos:1,comodin:1,origen:'extra_facil'}];M.misiones[3].hecha=true;M.misiones[3].comodin=1;M.puntos[1]+=2;
  M.comodines.avisos=[{id:502,icono:'⚔️',texto:'Luz te retó a un duelo de ventas hoy: ¡que gane la mejor!'}];});
await p.evaluate(()=>shibuPoll(false));await p.waitForSelector("#shibuDlg[open] .shibu-fiesta",{timeout:4000});await p.waitForTimeout(1600);
ok(/\+2\s*tokens/.test(await p.textContent(".fiesta-premio"))&&/\(\+1 de tus potenciadores\)/.test(await p.textContent(".fiesta-premio"))&&/🗒️ Libreta de pedidos/.test(await p.textContent("#shibuBody .mis-card.fiesta")),
  "al cumplir la del pergamino con el ×2, la celebración suma los tokens de la misión y los del comodín");
await foto("comodines-celebracion.png");
ok((await M()).vistosCom.indexOf(502)<0,"el aviso del duelo espera a que se cierre la celebración (no se pierde detrás)");
await p.click("#shibuOk");
await p.waitForFunction(()=>[...document.querySelectorAll(".shibu-aviso.com")].some(x=>/Luz te retó/.test(x.textContent)),null,{timeout:6000}).catch(()=>{});
ok([...await p.$$eval(".shibu-aviso.com",l=>l.map(x=>x.textContent))].some(t=>/Luz te retó/.test(t))&&(await M()).vistosCom.indexOf(502)>=0,
  "al cerrar la celebración sale el aviso del duelo y queda visto");
await p.waitForTimeout(2600);
// La pestaña «Maids» va junto a Edo; la maid ve su día con Shibu
const tabs=await p.$$eval("#areas [data-area]",l=>l.map(x=>x.dataset.area));
ok(tabs.indexOf("Maids")===tabs.indexOf("Edo")+1,"la pestaña «Maids» está junto a Edo ("+tabs.join(", ")+")");
await p.click('#areas [data-area="Maids"]');await p.waitForTimeout(300);
ok(/Tu día con Shibu/.test(await p.textContent("#areaBody"))&&await p.isVisible("#maidsPerfil")&&await p.isVisible("#maidsVentas")&&await p.isVisible("#maidsTienda")
  &&!(await p.$("#maidsJugar"))&&!(await p.isVisible('#areas [data-area="Maids"] .cnt')),"en «Maids» la maid ve su día con Shibu y entra a su perfil, sus ventas o la expendedora (los juegos, con las fichas)");
await foto("maids-mesera.png");
await p.click("#maidsVentas");await p.waitForSelector("#perfilDlg[open]");await p.waitForTimeout(400);
ok(await p.evaluate(()=>HUB.tab==="ventas"&&document.querySelector('#perfilLado [data-hub="ventas"]').classList.contains("on")),"«Mis ventas» de la pestaña «Maids» abre Mi perfil en sus ventas");
await p.click("#perfilClose");await p.waitForTimeout(200);
await p.click('#areas [data-area="Tokio"]');
// 4) Quien no juega (Gestión le apagó las misiones) no ve la pestaña ni la chapita
await p.evaluate(()=>{const o=window.__R.mis_estado;window.__R.mis_estado=function(a){const r=o(a);r.juega=false;return r;};});
await p.evaluate(()=>shibuPoll(false));await p.waitForTimeout(400);
await p.evaluate(()=>drawTables());await p.waitForTimeout(200);
ok(!(await p.isVisible("#btnShibu"))&&(await p.$$eval("#areas [data-area]",l=>l.map(x=>x.dataset.area))).indexOf("Maids")<0,"quien no juega no ve la chapita ni la pestaña «Maids»");
// Al salir, lo de esta maid no queda en la tablet para la siguiente
await p.evaluate(()=>lock());await p.waitForTimeout(200);
ok(await p.evaluate(()=>HUB.ventas===null&&HUB.ventasAt===0&&!document.getElementById("perfilDlg").open),"al salir, sus ventas se borran de la tablet (la siguiente que entra no las ve)");
}catch(e){fallos++;console.log("FALLÓ: "+e.message);}
ok(err.length===0,"sin errores de JavaScript"+(err.length?": "+err.join(" | "):""));
await b.close();srv.close();if(fallos){console.log(fallos+" prueba(s) fallaron");process.exit(1);}console.log("TODAS LAS PRUEBAS DE SHIBU PASARON");})();
