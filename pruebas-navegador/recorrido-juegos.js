// Juegos del personal con una sola moneda (pos-juegos.js): cada jugada cuesta 1 punto y lo que se gana vuelve a esos
// mismos puntos, sin tope por día. Tragamonedas, ruleta y blackjack con el Supabase falso, que decide lo que sale (la
// prueba lo fuerza con window.__JGO). Revisa que la animación termine justo en lo que dijo el servidor, que el punto se
// cobre al empezar la jugada pero el premio se vea recién cuando termina, que los puntos se pongan al día, el aviso de
// «sin puntos», que no haya tope por día, los juegos apagados, «reducir movimiento», el teléfono y que no haya errores de
// JavaScript. Lo que dice Shibu tiene que salir de data/shibu.json.
// Uso: node pruebas-navegador/recorrido-juegos.js   (CAPTURA_JUEGOS=carpeta guarda capturas a 1280×800)
"use strict";
const fs=require("fs"),path=require("path"),http=require("http"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");let fallos=0;function ok(c,m){if(c)console.log("ok: "+m);else{fallos++;console.log("FALLÓ: "+m);}}
const T={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2"};
const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split("?")[0]));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
const CAP=process.env.CAPTURA_JUEGOS;if(CAP)fs.mkdirSync(CAP,{recursive:true});
(async()=>{await new Promise(r=>srv.listen(8796,r));const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1280,height:800}})).newPage();
const err=[];p.on("pageerror",e=>err.push(e.message));p.on("dialog",d=>d.accept());
const menu=fs.readFileSync(path.join(ROOT,"data/menu.json"),"utf8");
await p.route("**/vendor/supabase-js-*/supabase.js",r=>r.fulfill({contentType:"application/javascript",body:"window.__MENU="+menu+";"+fs.readFileSync(path.join(ROOT,"pruebas-navegador/supabase-falso.js"),"utf8")}));
const pin=async c=>{for(const k of c)await p.click(`#pad [data-k="${k}"]`);};
const foto=async n=>{if(CAP)await p.screenshot({path:path.join(CAP,n)});};
const txt=s=>p.textContent(s);
const libre=id=>p.waitForFunction(i=>!document.getElementById(i).classList.contains("girando"),id,{timeout:15000});
// Los puntos: lo que dice la cabecera (y si su píldora está en cero) y lo que tiene la base
const saldo=()=>p.evaluate(()=>({cab:document.getElementById("jgoPuntos").textContent,cero:document.getElementById("jgoPuntosBox").classList.contains("cero"),
  base:window.__S.jgo.puntos,jugadas:window.__S.jgo.jugadas}));
const cont=async()=>{const s=await saldo();return s.cab+(s.cero?" en cero":"")+" · la base: "+s.base+" tokens y "+s.jugadas+" jugadas";};
// Mientras gira: apenas cambian los puntos de arriba (o si termina antes), cómo está todo en ese momento
const enGiro=(vista,res,desde)=>p.waitForFunction(([v,r,d])=>{const g=document.getElementById(v).classList.contains("girando"),c=document.getElementById("jgoPuntos").textContent;
  return c!==d||!g?{gira:g,cab:c,res:document.getElementById(r).textContent,hub:document.getElementById("jgoHubN").textContent,base:window.__S.jgo.puntos}:false;},[vista,res,desde],{timeout:4000}).then(h=>h.jsonValue(),()=>({}));
const burbuja=re=>p.waitForFunction(s=>new RegExp(s).test(document.getElementById("jgoBub").textContent),re.source,{timeout:8000}).then(()=>true,()=>false);
const FR=JSON.parse(fs.readFileSync(path.join(ROOT,"data/shibu.json"),"utf8"));
// ¿El globito dice una frase de Shibu de esa lista, y Shibu sale con la pose que Edgar eligió para esa frase?
const imgDe=(k,t)=>{const i=FR[k].indexOf(t),ps=i>=0&&FR.poses_frases&&FR.poses_frases[k]?FR.poses_frases[k][i]:"cara";return ps==="cara"?FR.imagen:"assets/shibu/"+ps+".webp";};
const dice=async k=>{const t=(await txt("#jgoBub")).trim();if(!FR[k].includes(t))return false;const w=imgDe(k,t);
  await p.waitForFunction(x=>{const i=document.querySelector("#jgoDlg .shibu-img");return i.getAttribute("src")===x&&!i.hidden&&i.complete&&i.naturalWidth>0;},w,{timeout:5000}).catch(()=>{});
  return p.evaluate(x=>{const i=document.querySelector("#jgoDlg .shibu-img");return i.getAttribute("src")===x&&!i.hidden;},w);};
// Qué casilla de la rueda quedó bajo la flecha (arriba): la rueda gira «w» grados y la casilla k está en k × 24°
const bajoFlecha=()=>p.evaluate(()=>{const w=+/rotate\(([-\d.]+)\)/.exec(document.getElementById("jgoRueda").getAttribute("transform"))[1];
  const n=document.querySelectorAll("#jgoRueda .r-cas").length,d=(((-w)%360)+360)%360;return {k:Math.round(d/(360/n))%n,resto:Math.abs(d/(360/n)-Math.round(d/(360/n)))};});
// Tocar una carta del menú: la carta hace su animación «usando» (0,3 s) y después se abre su juego
const VISTA={slot:"jgoSlot",rul:"jgoRul",bj:"jgoBj"};
const elige=async a=>{await p.click(`#jgoMenu [data-jgo="${a}"]`);await p.waitForSelector(`#${VISTA[a]}:not(.hidden)`,{timeout:3000});};
const ir=async(desde,a)=>{if(desde)await p.click(`#${desde} [data-volver]`);await elige(a);};
try{
await p.goto("http://localhost:8796/pos.html");await p.fill("#devEmail","a@b.c");await p.fill("#devPass","x");await p.click("#device button");
await pin("2222");await p.waitForSelector("#tablesView:not(.hidden)");await p.waitForTimeout(300);
if(await p.isVisible("#annDlg"))await p.keyboard.press("Escape");
// ---- Abrir: la cabecera dice sus puntos en la píldora dorada y que cada jugada cuesta 1 (ya no hay fichas ni «Hoy
//      ganaste»); tres tarjetas; la cara de Shibu (data/shibu.json → «imagen»)
await p.evaluate(()=>abrirJuegos());await p.waitForSelector("#jgoDlg[open]");
await p.waitForFunction(()=>/Tokens: 3/.test(document.getElementById("jgoPuntos").textContent));
const cab=await p.evaluate(()=>({pts:document.getElementById("jgoPuntos").textContent,cero:document.getElementById("jgoPuntosBox").classList.contains("cero"),
  oro:getComputedStyle(document.getElementById("jgoPuntosBox")).backgroundColor,todo:document.querySelector("#jgoDlg .jgo-cont").textContent.replace(/\s+/g," ").trim(),
  viejos:["jgoFichas","jgoFichasBox","jgoHoy","jgoPips"].filter(i=>document.getElementById(i))}));
ok(cab.pts==="Tokens: 3"&&!cab.cero&&cab.oro==="rgb(255, 201, 40)"&&cab.todo==="Tokens: 3 Cada jugada cuesta 1 token"&&!cab.viejos.length,
  "al abrir, la cabecera dice «Tokens: 3» en la píldora dorada y «Cada jugada cuesta 1 token», sin fichas ni lo ganado hoy («"+cab.todo+"»"+(cab.viejos.length?"; siguen "+cab.viejos.join(", "):"")+")");
ok(await p.evaluate(()=>[...document.querySelectorAll("#jgoMenu .carta-costo")].map(x=>x.title).join()==="Cuesta 1 token,Cuesta 1 token,Cuesta 1 token"&&!/ficha/i.test(document.getElementById("jgoDlg").textContent))&&
  (await txt("#jgoMenu .jgo-nota"))==="Cada jugada cuesta 1 de tus tokens y lo que ganas vuelve a ellos. Las misiones del día te dan más. Lo que sale en cada jugada lo decide el sistema.",
  "cada carta «Cuesta 1 token», la nota dice que cada jugada cuesta 1 de sus tokens y que lo ganado vuelve a ellos, y la ventana ya no habla de fichas");
ok((await p.$$eval("#jgoMenu [data-jgo] b",x=>x.map(y=>y.textContent))).join(",")==="Tragamonedas,Ruleta,Blackjack","tres tarjetas grandes: Tragamonedas, Ruleta y Blackjack");
const cara=()=>p.evaluate(()=>{const i=document.querySelector("#jgoDlg .shibu-img"),c=document.querySelector("#jgoDlg .shibu-badge");
  return {img:!i.hidden&&i.complete&&i.naturalWidth>0,src:i.getAttribute("src")||"",circulo:getComputedStyle(c).display!=="none"&&!c.hidden,texto:c.textContent,color:getComputedStyle(c).backgroundColor};});
const FR_IMG=JSON.parse(fs.readFileSync(path.join(ROOT,"data/shibu.json"),"utf8")).imagen;
await p.waitForFunction(()=>!/Un momento/.test(document.getElementById("jgoBub").textContent),null,{timeout:5000}).catch(()=>{});
ok(await dice("juego_hola"),"Shibu saluda con una frase suya de data/shibu.json y con la pose elegida para ella: «"+(await txt("#jgoBub"))+"»");
let k=await cara();
ok(FR_IMG==="assets/shibu/cara.webp"&&k.img&&!k.circulo&&(k.src===FR_IMG||/^assets\/shibu\/[a-z0-9-]+\.webp$/.test(k.src)),"su imagen carga («"+k.src+"») y el círculo con su nombre se esconde");
await foto("menu.png");
// Con otra «imagen» en data/shibu.json sale esa (la misma de la bienvenida) en vez del círculo
await p.evaluate(()=>{SHIBU.frases.imagen="assets/pos-192.png";SHIBU.frases._pf=SHIBU.frases.poses_frases;SHIBU.frases.poses_frases=null;});await p.click("#jgoCerrar");await p.evaluate(()=>abrirJuegos());
await p.waitForFunction(()=>{const i=document.querySelector("#jgoDlg .shibu-img");return !i.hidden&&i.getAttribute("src")==="assets/pos-192.png"&&i.complete&&i.naturalWidth>0;},null,{timeout:5000}).catch(()=>{});
k=await cara();
ok(k.img&&k.src==="assets/pos-192.png"&&!k.circulo,"con «imagen» en data/shibu.json sale su imagen y el círculo se esconde");
await p.evaluate(()=>{delete SHIBU.frases.imagen;});await p.click("#jgoCerrar");await p.evaluate(()=>abrirJuegos());
await p.waitForFunction(()=>/Tokens: 3/.test(document.getElementById("jgoPuntos").textContent));
k=await cara();
ok(!k.img&&k.circulo&&k.texto==="Shibu"&&k.color==="rgb(224, 138, 60)","sin «imagen» vuelve el círculo naranja con su nombre (y no se pide ningún archivo)");
await p.evaluate(i=>{SHIBU.frases.imagen=i;SHIBU.frases.poses_frases=SHIBU.frases._pf;},FR_IMG);
// ---- Tragamonedas con premio forzado (dos iguales = 1 punto): paran uno tras otro en lo que dijo el servidor
await ir(null,"slot");
ok(await p.isVisible("#jgoSlot")&&/3 iguales = 3 tokens · 2 iguales = 1 token/.test(await txt("#jgoSlot .jgo-premios"))&&(await txt("#jgoGirar"))==="Girar (1 token)","la tragamonedas muestra sus premios y «Girar (1 token)»");
await p.evaluate(()=>{window.__JGO={carretes:["ramen","ramen","sushi"]};window.__paros=[];
  new MutationObserver(ms=>ms.forEach(m=>{if(m.target.classList.contains("jgo-carrete")&&m.target.dataset.sym)window.__paros.push(performance.now());})).observe(document.getElementById("jgoCarretes"),{attributes:true,subtree:true,attributeFilter:["data-sym"]});});
await p.click("#jgoGirar");
ok(await p.evaluate(()=>document.getElementById("jgoSlot").classList.contains("girando")&&document.getElementById("jgoGirar").disabled&&document.querySelectorAll("#jgoCarretes .gira").length===3),"al tocar «Girar» giran los tres carretes y el botón se apaga");
// Mientras giran, la base ya cobró el punto y pagó el premio (3 − 1 + 1), pero arriba se ve lo que le quedó al pagar la
// jugada y abajo todavía nada
let gira=await enGiro("jgoSlot","jgoSlotRes","Tokens: 3");
ok(gira.gira&&gira.cab==="Tokens: 2"&&!gira.res&&gira.base===3,"el token se cobra al girar («"+gira.cab+"»), pero el premio no se ve antes de que paren (la base ya tiene "+gira.base+"; abajo: «"+(gira.res||"")+"»)");
ok(await dice("juego_suerte"),"mientras gira, Shibu dice una de sus frases de «suerte»: «"+(await txt("#jgoBub"))+"»");
await libre("jgoSlot");
const centro=await p.$$eval("#jgoCarretes .jgo-carrete",cs=>cs.map(c=>c.dataset.sym+":"+((c.querySelector(".centro use")||{getAttribute:()=>""}).getAttribute("href"))));
ok(centro.join(",")==="ramen:#js-ramen,ramen:#js-ramen,sushi:#js-sushi","los carretes paran justo en lo que dijo el servidor: "+centro.join(", "));
const paros=await p.evaluate(()=>window.__paros),gaps=paros.slice(1).map((x,i)=>Math.round(x-paros[i]));
ok(paros.length===3&&gaps.every(g=>g>=480&&g<=760),"paran uno tras otro, unos 0,6 s entre cada uno ("+gaps.join(" ms y ")+" ms)");
ok(/¡Ganaste! \+1 token/.test(await txt("#jgoSlotRes"))&&await p.evaluate(()=>[...document.querySelectorAll("#jgoCarretes .jgo-carrete")].map(c=>c.classList.contains("gana")).join()==="true,true,false"),
  "muestra el premio («"+(await txt("#jgoSlotRes"))+"») y resalta los dos ramen");
ok(await p.evaluate(()=>!!document.querySelector("#jgoSlot .jgo-confeti")),"festeja con confeti");
let s=await saldo();
ok(s.cab==="Tokens: 3"&&s.base===3&&s.jugadas===1,"al parar, el premio vuelve a sus tokens: 3 − 1 + 1 ("+await cont()+")");
ok(await dice("juego_gana"),"con premio, Shibu dice una de sus frases de «gana»: «"+(await txt("#jgoBub"))+"»");
await p.waitForTimeout(300);await foto("tragamonedas.png");
// ---- Ruleta: una rueda de premios de 15 casillas (12 con la cara de Shibu, x1, x2 y x3); sale una casilla de Shibu
await ir("jgoSlot","rul");
ok(!(await p.isDisabled("#jgoRulGirar"))&&await p.locator("#jgoRueda .r-cas").count()===15&&await p.locator('#jgoRueda use[href="#js-shibu"]').count()===12
  &&(await p.$$eval("#jgoRueda .r-mult",l=>l.map(x=>x.textContent))).join()==="x3,x1,x2","la ruleta es una rueda de 15 casillas: 12 con Shibu y x1, x2 y x3; «Girar» listo sin apostar");
ok(/x1 = 1 token · x2 = 2 tokens · x3 = 3 tokens · Shibu = nada/.test(await txt("#jgoRulPremios"))&&(await txt("#jgoRulGirar"))==="Girar (1 token)","la ruleta muestra sus premios: «"+(await txt("#jgoRulPremios"))+"» y «Girar (1 token)»");
await p.evaluate(()=>{window.__JGO={casilla:3};});
await p.click("#jgoRulGirar");
ok(await p.evaluate(()=>document.getElementById("jgoRul").classList.contains("girando")&&document.getElementById("jgoRulGirar").disabled),"mientras gira no se puede volver a girar");
ok(await dice("juego_suerte"),"mientras gira, Shibu dice una de sus frases de «suerte»");
await libre("jgoRul");
let bajo=await bajoFlecha();
ok(bajo.k===3&&bajo.resto<0.02,"la rueda frena con la casilla que dijo el servidor justo bajo la flecha (casilla "+bajo.k+")");
ok(/Salió Shibu: sin premio esta vez/.test(await txt("#jgoRulRes"))&&(await txt("#jgoHubN"))===""&&await p.evaluate(()=>document.getElementById("jgoHubShibu").getAttribute("visibility")==="visible"&&document.getElementById("jgoHubEst").getAttribute("visibility")==="hidden")&&await p.evaluate(()=>document.querySelectorAll("#jgoRueda .r-cas")[3].classList.contains("sale")),
  "dice «"+(await txt("#jgoRulRes"))+"», el centro muestra a Shibu y la casilla queda marcada");
ok(await dice("juego_pierde"),"sin premio, Shibu dice una de sus frases de «pierde»: «"+(await txt("#jgoBub"))+"»");
s=await saldo();
ok(s.cab==="Tokens: 2"&&s.base===2&&s.jugadas===2,"salió Shibu: se fue el token de la jugada y no hay premio ("+await cont()+")");
await p.waitForTimeout(600);await foto("ruleta.png");
// ---- Blackjack con mazo fijo: 5♠ 6♥ contra 10♣ y la tapada 7♦; pide (9♣ → 20) y se planta: gana
await ir("jgoRul","bj");
ok(await p.isVisible("#jgoRepartir")&&(await txt("#jgoRepartir"))==="Repartir (1 token)"&&!(await p.isVisible("#jgoPedir")),"el blackjack empieza con «Repartir (1 token)»");
ok(/ganar = 1 token · blackjack = 2 tokens · empate = te devuelve el token/.test(await txt("#jgoBj .jgo-premios")),"el blackjack muestra sus premios: «"+(await txt("#jgoBj .jgo-premios"))+"»");
await p.evaluate(()=>{window.__JGO={mazo:["5♠","10♣","6♥","7♦","9♣"]};});
await p.click("#jgoRepartir");
const animando=await p.waitForFunction(()=>{const c=document.querySelector("#jgoBjJ .jgo-carta");return c?c.getAnimations().length>0:false;},null,{polling:"raf",timeout:3000}).then(()=>true,()=>false);
await libre("jgoBj");
const mesa=()=>p.evaluate(()=>({j:[...document.querySelectorAll("#jgoBjJ .jgo-carta")].map(c=>c.dataset.carta).join(" "),c:[...document.querySelectorAll("#jgoBjC .jgo-carta")].map(c=>c.classList.contains("tapada")?"tapada":c.dataset.carta).join(" ")}));
let m=await mesa();
ok(animando&&m.j==="5♠ 6♥"&&m.c==="10♣ tapada","se reparten con animación dos cartas a cada uno y la segunda del crupier boca abajo ("+m.j+" / "+m.c+")");
ok((await txt("#jgoBjTotJ"))==="11"&&(await txt("#jgoBjTotC"))==="?"&&await p.isVisible("#jgoPedir")&&await p.isVisible("#jgoPlantarse")&&!(await p.isDisabled("#jgoPedir")),"total 11, el del crupier oculto, y se puede «Pedir» o «Plantarse»");
s=await saldo();
ok(s.cab==="Tokens: 1"&&s.base===1&&s.jugadas===3,"el token de la mano ya se cobró ("+await cont()+")");
await p.click("#jgoPedir");await libre("jgoBj");m=await mesa();
ok(m.j==="5♠ 6♥ 9♣"&&(await txt("#jgoBjTotJ"))==="20"&&m.c==="10♣ tapada"&&(await txt("#jgoPuntos"))==="Tokens: 1","«Pedir» trae otra carta (9♣ → 20), no cobra otro token y la del crupier sigue boca abajo");
await p.click("#jgoPlantarse");
const volteo=await p.waitForFunction(()=>{const c=document.querySelectorAll("#jgoBjC .jgo-carta")[1];if(!c||c.classList.contains("tapada"))return false;
  return {anim:c.querySelector(".jgo-carta-in").getAnimations().length,cab:document.getElementById("jgoPuntos").textContent,res:document.getElementById("jgoBjRes").textContent};},null,{polling:"raf",timeout:4000}).then(h=>h.jsonValue(),()=>({anim:0}));
await libre("jgoBj");m=await mesa();
ok(m.c==="10♣ 7♦"&&volteo.anim>0&&(await txt("#jgoBjTotC"))==="17","al plantarse, la carta del crupier se voltea con animación (7♦ → 17)");
ok(volteo.cab==="Tokens: 1"&&!volteo.res,"mientras se voltea, arriba siguen los tokens de antes («"+volteo.cab+"») y todavía no se dice quién ganó (la base ya tiene 2)");
ok(/¡Ganaste la mano! \+1 token/.test(await txt("#jgoBjRes"))&&await dice("juego_gana"),"20 contra 17: «"+(await txt("#jgoBjRes"))+"» y Shibu: «"+(await txt("#jgoBub"))+"»");
s=await saldo();
ok(s.cab==="Tokens: 2"&&s.base===2&&s.jugadas===3,"con la mano terminada, el premio vuelve a sus tokens: 1 + 1 ("+await cont()+")");
ok(await p.isVisible("#jgoOtra")&&(await txt("#jgoOtra"))==="Otra mano (1 token)"&&!(await p.isVisible("#jgoPedir"))&&!(await p.isVisible("#jgoPlantarse")),"al terminar la mano se ofrece «Otra mano (1 token)»");
ok(await p.evaluate(()=>window.__jgoLlamadas.every(a=>a.p_emp===2&&a.p_pin==="2222")),"cada jugada va con el empleado y su PIN");
await p.waitForTimeout(300);await foto("blackjack.png");
// ---- Sin puntos: el servidor rechaza la jugada sin cobrar nada y Shibu lo dice; todo sigue usable. Primero sin que la
//      tablet lo sepa (los gastó en otra parte: arriba todavía dice 2), después ya sabiéndolo: ahí no gira en vano
await p.evaluate(()=>{window.__S.jgo.puntos=0;});
await ir("jgoBj","slot");
const SIN="No tienes tokens para jugar: cada jugada cuesta 1 token y las misiones te dan más";
const aviso=id=>p.waitForFunction(i=>document.getElementById(i).classList.contains("aviso"),id,{timeout:8000}).then(()=>true,()=>false);
const jugadas0=(await saldo()).jugadas;
await p.click("#jgoGirar");
ok(await aviso("jgoSlotRes")&&(await txt("#jgoSlotRes"))===SIN&&await dice("sin_puntos"),
  "sin tokens: debajo dice «"+(await txt("#jgoSlotRes"))+"» y Shibu, con su pose: «"+(await txt("#jgoBub"))+"»");
await libre("jgoSlot");
await p.waitForFunction(()=>document.getElementById("jgoPuntos").textContent==="Tokens: 0",null,{timeout:5000}).catch(()=>{});
s=await saldo();
ok(s.cab==="Tokens: 0"&&s.cero&&(await p.evaluate(()=>getComputedStyle(document.getElementById("jgoPuntosBox")).backgroundColor))==="rgb(255, 255, 255)"&&s.base===0&&s.jugadas===jugadas0,
  "no se cobró nada y arriba queda al día, con la píldora en blanco ("+await cont()+")");
ok(await p.evaluate(()=>document.getElementById("jgoBub").classList.contains("info"))&&!(await p.isDisabled("#jgoGirar")),"el aviso no sale como error y se puede seguir usando");
ok(await p.evaluate(()=>!document.getElementById("notice")||!document.getElementById("notice").classList.contains("show")),"no aparece el aviso grande de error (no hace falta tocar «Entendido»)");
// Ya sabiendo que tiene 0, los carretes no se mueven (igual le pregunta al servidor, que es el que decide)
await p.waitForFunction(()=>[...document.querySelectorAll("#jgoCarretes .jgo-carrete")].every(c=>c.dataset.sym),null,{timeout:5000});
const quietos=await p.$$eval("#jgoCarretes .jgo-carrete",cs=>cs.map(c=>c.dataset.sym).join()),llamadas=await p.evaluate(()=>window.__jgoLlamadas.length);
await p.evaluate(()=>{window.__giros=0;window.__obsGiros=new MutationObserver(ms=>ms.forEach(m=>{if(m.target.classList.contains("gira"))window.__giros++;}));
  window.__obsGiros.observe(document.getElementById("jgoCarretes"),{attributes:true,subtree:true,attributeFilter:["class"]});});
await p.click("#jgoGirar");
ok(await aviso("jgoSlotRes")&&(await txt("#jgoSlotRes"))===SIN&&await dice("sin_puntos"),"otra vez sin tokens: el mismo aviso debajo y Shibu: «"+(await txt("#jgoBub"))+"»");
await libre("jgoSlot");
const otra=await p.evaluate(()=>{window.__obsGiros.disconnect();return {giros:window.__giros,llamadas:window.__jgoLlamadas.length,syms:[...document.querySelectorAll("#jgoCarretes .jgo-carrete")].map(c=>c.dataset.sym).join()};});
s=await saldo();
ok(otra.giros===0&&otra.syms===quietos&&otra.llamadas===llamadas+1&&s.base===0&&s.jugadas===jugadas0&&!(await p.isDisabled("#jgoGirar")),
  "ya sabiendo que tiene 0, los carretes no se mueven ("+otra.syms+"), igual decide el servidor y se puede seguir usando");
// Al volver a abrir sin puntos, Shibu lo dice al saludar
await p.click("#jgoCerrar");await p.evaluate(()=>abrirJuegos());
await p.waitForFunction(()=>!/Un momento/.test(document.getElementById("jgoBub").textContent),null,{timeout:5000}).catch(()=>{});
ok(await dice("sin_puntos")&&(await saldo()).cero,"al abrir sin tokens, Shibu lo dice al saludar: «"+(await txt("#jgoBub"))+"»");
// ---- Sin tope por día: ya ganó 2 puntos jugando hoy y cada x3 igual paga sus 3 puntos enteros (sin notita del tope);
//      después se puede seguir jugando. Mientras la rueda gira, arriba ya se cobró el punto y el premio todavía no se ve.
await p.evaluate(()=>{window.__S.jgo.puntos=1;window.__JGO={casilla:0};});
await p.click("#jgoCerrar");await p.evaluate(()=>abrirJuegos());await p.waitForFunction(()=>/Tokens: 1/.test(document.getElementById("jgoPuntos").textContent));
await elige("rul");
await p.click("#jgoRulGirar");
gira=await enGiro("jgoRul","jgoRulRes","Tokens: 1");
ok(gira.gira&&gira.cab==="Tokens: 0"&&!gira.res&&gira.hub==="?"&&gira.base===3,"mientras gira la rueda, arriba ya se cobró el token («"+gira.cab+"») y el x3 todavía no se ve (la base ya tiene "+gira.base+")");
await libre("jgoRul");
bajo=await bajoFlecha();s=await saldo();
ok(bajo.k===0&&(await txt("#jgoRulRes"))==="¡x3! +3 tokens"&&!(await p.$("#jgoRulRes small"))&&(await txt("#jgoHubN"))==="x3"&&s.cab==="Tokens: 3"&&s.base===3,
  "salió x3 con 2 tokens ya ganados hoy jugando: paga sus 3 tokens enteros, sin notita del tope: «"+(await txt("#jgoRulRes"))+"» ("+await cont()+")");
ok(await dice("juego_gana"),"Shibu lo comenta con una de sus frases de «gana» (ya no hay frases del tope): «"+(await txt("#jgoBub"))+"»");
await p.click("#jgoRulGirar");await libre("jgoRul");
s=await saldo();
ok((await bajoFlecha()).k===0&&(await txt("#jgoRulRes"))==="¡x3! +3 tokens"&&s.cab==="Tokens: 5"&&s.base===5,
  "otro x3: otra vez +3 enteros, con 8 tokens ganados hoy jugando («"+(await txt("#jgoRulRes"))+"», "+await cont()+")");
const jugadas1=s.jugadas;
await p.evaluate(()=>{window.__JGO={casilla:5};});
await p.click("#jgoRulGirar");await libre("jgoRul");
s=await saldo();
ok(!(await p.evaluate(()=>document.getElementById("jgoRulRes").classList.contains("aviso")))&&(await bajoFlecha()).k===5&&(await txt("#jgoRulRes"))==="¡x1! +1 token"&&
  s.cab==="Tokens: 5"&&s.base===5&&s.jugadas===jugadas1+1&&!(await p.isDisabled("#jgoRulGirar")),"y se puede seguir jugando: la jugada siguiente pasa y paga lo suyo («"+(await txt("#jgoRulRes"))+"», "+await cont()+")");
// ---- Juegos apagados
await p.evaluate(()=>{window.__S.jgo.activo=false;});
await p.click("#jgoCerrar");
ok(!(await p.isVisible("#jgoDlg")),"«Cerrar» cierra la ventana");
await p.evaluate(()=>abrirJuegos());
await p.waitForFunction(()=>!document.getElementById("jgoApagado").classList.contains("hidden"));
ok(/Los juegos están apagados por hoy/.test(await txt("#jgoApagado"))&&/Los juegos están apagados por hoy/.test(await txt("#jgoBub"))&&
  await p.evaluate(()=>[...document.querySelectorAll("#jgoMenu [data-jgo]")].every(x=>x.disabled)),"con los juegos apagados se avisa «Los juegos están apagados por hoy» y no se puede jugar");
// ---- Reducir movimiento: el resultado sale de una vez, sin girar (con su último punto: tres estrellas pagan 3)
await p.evaluate(()=>{Object.assign(window.__S.jgo,{activo:true,puntos:1});window.__JGO={carretes:["estrella","estrella","estrella"]};});
await p.emulateMedia({reducedMotion:"reduce"});
await p.click("#jgoCerrar");await p.evaluate(()=>abrirJuegos());await p.waitForFunction(()=>/Tokens: 1/.test(document.getElementById("jgoPuntos").textContent));
await ir(null,"slot");
const t1=Date.now();await p.click("#jgoGirar");await libre("jgoSlot");const dt=Date.now()-t1;
ok(dt<1000&&(await p.$$eval("#jgoCarretes .jgo-carrete",cs=>cs.map(c=>c.dataset.sym).join()))==="estrella,estrella,estrella"&&/\+3 tokens/.test(await txt("#jgoSlotRes"))&&
  await p.evaluate(()=>!document.querySelector("#jgoSlot .jgo-confeti"))&&(await txt("#jgoPuntos"))==="Tokens: 3","con «reducir movimiento» el resultado y los tokens (1 − 1 + 3) salen sin girar ni confeti ("+dt+" ms)");
ok(await dice("juego_mayor"),"tres iguales: Shibu dice una de sus frases del premio mayor: «"+(await txt("#jgoBub"))+"»");
await p.emulateMedia({reducedMotion:"no-preference"});
// ---- Empate en el blackjack (17 contra 17): vuelve el punto de la mano y Shibu tiene frases propias para el empate
await p.evaluate(()=>{window.__JGO={mazo:["10♠","10♣","7♥","7♦"]};});
await ir("jgoSlot","bj");
await p.click(await p.isVisible("#jgoOtra")?"#jgoOtra":"#jgoRepartir");await libre("jgoBj");
const enMano=await saldo();
await p.click("#jgoPlantarse");await libre("jgoBj");
s=await saldo();
ok((await txt("#jgoBjRes"))==="Empate: te devolvemos el token"&&await dice("juego_empate")&&enMano.cab==="Tokens: 2"&&s.cab==="Tokens: 3"&&s.base===3,
  "17 contra 17: «"+(await txt("#jgoBjRes"))+"»: el token que se cobró al repartir ("+enMano.cab+") vuelve ("+s.cab+") y Shibu: «"+(await txt("#jgoBub"))+"»");
await p.click("#jgoBj [data-volver]");await elige("slot");
// ---- Ruleta con premio: sale x2 → +2 puntos, confeti y Shibu contento
await p.evaluate(()=>{window.__JGO={casilla:10};});
await ir("jgoSlot","rul");
await p.click("#jgoRulGirar");await libre("jgoRul");
ok((await bajoFlecha()).k===10&&/¡x2! \+2 tokens/.test(await txt("#jgoRulRes"))&&(await txt("#jgoHubN"))==="x2"&&await dice("juego_gana")&&await p.evaluate(()=>!!document.querySelector("#jgoRul .jgo-confeti"))&&
  (await txt("#jgoPuntos"))==="Tokens: 4","salió x2: «"+(await txt("#jgoRulRes"))+"», confeti, Shibu: «"+(await txt("#jgoBub"))+"» y sus tokens quedan en 3 − 1 + 2 ("+await cont()+")");
await p.waitForTimeout(700);await foto("ruleta-gana.png");
await p.click("#jgoRul [data-volver]");await elige("slot");
// ---- Tamaños (Edgar, 28/11: pantalla completa sin deslizar y Shibu grande): en la tablet, la Fire acostada y de pie y el
//      teléfono de pie y acostado, la ventana llena la pantalla, cada vista cabe entera sin desplazar, nada se sale a lo
//      ancho, los botones miden 44 px o más y la imagen de Shibu mide al menos 110 px de alto
await p.evaluate(()=>{window.__S.jgo.puntos=3;});
const medir=()=>p.evaluate(()=>{const d=document.getElementById("jgoDlg"),r=d.getBoundingClientRect(),chicos=[...d.querySelectorAll("button")].filter(x=>x.offsetParent).map(x=>x.getBoundingClientRect()).filter(q=>q.width<44||q.height<44);
  const i=d.querySelector(".shibu-img"),ir=i&&!i.hidden?i.getBoundingClientRect():{height:0};
  return {ancho:d.scrollWidth<=d.clientWidth+1&&r.left>=-1&&r.right<=innerWidth+1,chicos:chicos.length,cabe:d.scrollHeight<=d.clientHeight+1,
    llena:Math.abs(r.width-innerWidth)<=1&&Math.abs(r.height-innerHeight)<=1,shibu:Math.round(ir.height)};});
for(const [nombre,w,h] of [["la tablet",1280,800],["la Fire acostada",962,601],["la Fire de pie",601,962],["el teléfono acostado",844,390],["el teléfono",390,844]]){
  await p.setViewportSize({width:w,height:h});await p.click("#jgoCerrar");await p.evaluate(()=>abrirJuegos());await p.waitForTimeout(300);
  let bien=true;const detalle=[];
  for(const v of ["menu","slot","rul","bj"]){
    if(v!=="menu"){if(!(await p.isVisible("#jgoMenu")))await p.click(".jgo-vista:not(.hidden) [data-volver]");await elige(v);}
    await p.waitForTimeout(350);const x=await medir();
    const mal=(x.ancho?"":" se sale a lo ancho")+(x.chicos?" con "+x.chicos+" botones chicos":"")+(x.cabe?"":" no cabe sin desplazar")+
      (x.llena?"":" no llena la pantalla")+(x.shibu>=110?"":" con Shibu de "+x.shibu+" px");
    detalle.push(v+mal);if(mal)bien=false;
    if(CAP&&w<500)await p.screenshot({path:path.join(CAP,"telefono-"+{menu:"menu",slot:"tragamonedas",rul:"ruleta",bj:"blackjack"}[v]+".png")});}
  ok(bien,"en "+nombre+" ("+w+"×"+h+") los juegos llenan la pantalla, cada vista cabe entera, nada se sale a lo ancho, los botones miden 44 px o más y Shibu se ve grande ("+detalle.join(", ")+")");
}
await p.click("#jgoBj [data-volver]");
await elige("rul");await p.waitForTimeout(300);
ok(await p.evaluate(()=>{const b=document.getElementById("jgoRulGirar").getBoundingClientRect();return b.bottom<=innerHeight&&b.top>=0;}),"en el teléfono «Girar» de la ruleta queda a la vista");
}catch(e){fallos++;console.log("FALLÓ: la prueba se detuvo: "+e.message);}
ok(err.length===0,"sin errores de JavaScript"+(err.length?": "+err.join(" | "):""));
await b.close();srv.close();if(fallos){console.log(fallos+" prueba(s) fallaron");process.exit(1);}console.log("TODAS LAS PRUEBAS DE LOS JUEGOS PASARON");})();
