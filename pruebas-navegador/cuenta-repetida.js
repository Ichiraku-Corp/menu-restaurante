// Cuenta repetida (Edgar, 22/12): antes de cerrar una cuenta igual a otra recién cobrada, la caja pregunta «¿Es otra cuenta?».
// «Cancelar» no cobra; «Sí, es otra cuenta» cobra. Si la base no contesta a tiempo, se cobra sin preguntar.
// Uso: node pruebas-navegador/cuenta-repetida.js   (CAPTURA=archivo.png guarda la foto de la pregunta)
"use strict";
const fs=require("fs"),path=require("path"),http=require("http"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");let fallos=0;function ok(c,m){if(c)console.log("ok: "+m);else{fallos++;console.log("FALLÓ: "+m);}}
const T={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2"};
const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split("?")[0]));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(r=>srv.listen(8823,r));const b=await chromium.launch();
const p=await (await b.newContext({viewport:{width:1280,height:800},deviceScaleFactor:process.env.CAPTURA?2:1})).newPage();
const err=[];p.on("pageerror",e=>err.push(e.message));p.on("dialog",d=>d.accept());
const menu=fs.readFileSync(path.join(ROOT,"data/menu.json"),"utf8");
await p.route("**/vendor/supabase-js-*/supabase.js",r=>r.fulfill({contentType:"application/javascript",body:"window.__MENU="+menu+";"+fs.readFileSync(path.join(ROOT,"pruebas-navegador/supabase-falso.js"),"utf8")}));
const pin=async(c)=>{for(const k of c)await p.click(`#pad [data-k="${k}"]`);};
const cliente=async()=>{if(await p.isVisible("#cliDlg")){await p.fill("#cQ","04141112233");await p.waitForSelector("#cName:visible, #cFicha:visible");if(await p.isVisible("#cName"))await p.fill("#cName","Cliente Prueba");await p.click("#cOk");await p.waitForSelector("#payDlg[open]");}};
await p.goto("http://localhost:8823/pos.html");await p.fill("#devEmail","a@b.c");await p.fill("#devPass","x");await p.click("#device button");
await pin("2222");await p.waitForSelector("#tablesView:not(.hidden)");await p.waitForTimeout(400);
if(await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
await p.click("#btnCaja");await p.waitForTimeout(200);await p.click("#openCash");await p.waitForTimeout(300);await p.click("#cashClose").catch(()=>{});
// La base de prueba: pos_cuenta_parecida responde lo que diga window.__PARECIDA (o tarda, con window.__LENTA)
await p.evaluate(()=>{window.__llamadas=[];window.__R.pos_cuenta_parecida=function(a){window.__llamadas.push(a);
  if(window.__LENTA) return new Promise(function(res){setTimeout(function(){res(window.__PARECIDA||null);},6000);});
  return window.__PARECIDA||null;};});
const abrirYCobrar=async(mesa)=>{
  await p.click('#areas [data-area="Tokio"]');await p.click(`#areaBody [data-table] .num:text-is("${mesa}")`);await p.waitForSelector("#orderView:not(.hidden)");
  await p.click('#cats button:has-text("Entradas")');await p.click('#dishes button:has-text("Gyozas")');await p.click('#dishes button:has-text("Gyozas")');await p.click("#send");await p.waitForTimeout(300);
  await p.click("#pay");await p.waitForTimeout(300);await cliente();await p.click('#payMethods [data-m="efectivo_usd"]');await p.waitForTimeout(150);
  return await p.evaluate(()=>cur.order);
};
const estado=async(id)=>await p.evaluate(i=>(window.__S.orders.find(o=>o.id===i)||{}).status,id);
// 1) Sin otra igual: cobra directo (la base sí se consulta, una vez)
const o1=await abrirYCobrar("2");
await p.click("#payOk");await p.waitForTimeout(500);
ok(await estado(o1)==="cobrada"&&!(await p.isVisible("#askDlg")),"sin otra cuenta igual, cobra sin preguntar");
ok(await p.evaluate(o=>window.__llamadas.length===1&&window.__llamadas[0].p_order===o&&window.__llamadas[0].p_pin==="2222",o1),"antes de cobrar se consulta a la base con la cuenta y el PIN");
// 2) Hay otra igual hace 6 min: pregunta; «Cancelar» no cobra
const o2=await abrirYCobrar("4");
// (la otra cuenta tiene los mismos platos: el mismo total)
const tot2=await p.evaluate(()=>{window.__PARECIDA={id:9001,label:"Tokio 3",minutos:6,total:Number(cur.data.totals.total),cobro:"Euka"};return Number(cur.data.totals.total);});
const ref2="Ref "+tot2.toFixed(2).replace(".",",");
await p.click("#payOk");await p.waitForSelector("#askDlg[open]",{timeout:3000}).catch(()=>{});
const titulo=await p.textContent("#askTitle"),ayuda=await p.textContent("#askHelp");
ok(await p.isVisible("#askDlg")&&titulo==="¿Es otra cuenta?","con una cuenta igual recién cobrada, pregunta «¿Es otra cuenta?»");
ok(ayuda==="Hace 6 min se cobró Tokio 3 con los mismos platos ("+ref2+"). Si es la misma cuenta, no la cobres otra vez: toca «Cancelar».","dice cuál, hace cuánto y el total ("+ayuda+")");
ok(await p.isVisible('#askBtns [data-askv="si"]')&&(await p.textContent('#askBtns [data-askv="si"]'))==="Sí, es otra cuenta"&&await p.isVisible("#askCancel"),"botones: «Cancelar» y «Sí, es otra cuenta»");
if(process.env.CAPTURA) await p.screenshot({path:process.env.CAPTURA});
await p.click("#askCancel");await p.waitForTimeout(300);
ok(await estado(o2)!=="cobrada"&&await p.isVisible("#payDlg")&&!(await p.isVisible("#askDlg")),"«Cancelar» no cobra y deja el cobro abierto");
ok((await p.textContent("#payErr"))==="No se cobró. Revisa si esta cuenta ya se cobró en Tokio 3."&&!(await p.isDisabled("#payOk")),"dice que no se cobró y deja volver a intentar");
// «Sí, es otra cuenta» cobra
await p.click("#payOk");await p.waitForSelector("#askDlg[open]",{timeout:3000}).catch(()=>{});
await p.click('#askBtns [data-askv="si"]');await p.waitForTimeout(500);
ok(await estado(o2)==="cobrada"&&!(await p.isVisible("#payDlg")),"«Sí, es otra cuenta» cobra");
// 3) Si la base tarda, cobra sin preguntar (nunca frena el cobro)
await p.evaluate(()=>{window.__LENTA=true;});
const o3=await abrirYCobrar("5");
const t0=Date.now();await p.click("#payOk");
await p.waitForFunction(i=>(window.__S.orders.find(o=>o.id===i)||{}).status==="cobrada",o3,{timeout:5000}).catch(()=>{});
const tardo=Date.now()-t0;
ok(await estado(o3)==="cobrada"&&tardo<4000,"si la base tarda más de 2,5 s, cobra sin preguntar ("+tardo+" ms)");
await p.waitForTimeout(4000);
ok(!(await p.isVisible("#askDlg")),"y la respuesta que llega tarde ya no pregunta");
// 4) Si la base no tiene la función (o falla), cobra sin preguntar
await p.evaluate(()=>{window.__LENTA=false;delete window.__R.pos_cuenta_parecida;});
const o4=await abrirYCobrar("6");
await p.click("#payOk");await p.waitForTimeout(500);
ok(await estado(o4)==="cobrada"&&!(await p.isVisible("#askDlg")),"si la base no responde la pregunta, cobra igual");
ok(err.length===0,"sin errores en la página"+(err.length?": "+err.join(" | "):""));
await b.close();srv.close();
console.log(fallos?fallos+" FALLARON":"TODAS LAS PRUEBAS DE CUENTA REPETIDA PASARON");process.exit(fallos?1:0);})();
