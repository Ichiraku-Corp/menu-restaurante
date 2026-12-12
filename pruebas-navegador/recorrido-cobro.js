// Cobro en varios pases: «pasa 5.000 aquí y 5.000 en la otra» cuadra al céntimo en bolívares.
// Uso: node pruebas-navegador/recorrido-cobro.js
"use strict";
const fs=require("fs"),path=require("path"),http=require("http"),{chromium}=require("playwright");
// Feria (Edgar, 12/12): al abrir un pedido nuevo en una mesa de la Feria se piden teléfono y nombre del cliente
async function feriaCliente(pg, tel, nombre) {
  if (!(await pg.waitForSelector("#cliDlg[open]", { timeout: 1500 }).catch(() => null))) return false;
  await pg.fill("#cQ", tel || "04140001122"); await pg.waitForSelector("#cName:visible, #cFicha:visible");
  if (await pg.isVisible("#cName")) await pg.fill("#cName", nombre || "Cliente Feria");
  await pg.click("#cOk"); await pg.waitForSelector("#cliDlg:not([open])", { timeout: 3000 }).catch(() => null); await pg.waitForTimeout(150);
  return true;
}
const ROOT=path.join(__dirname,"..");let fallos=0;function ok(c,m){if(c)console.log("ok: "+m);else{fallos++;console.log("FALLÓ: "+m);}}
const T={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp"};
const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(r=>srv.listen(8795,r));const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1000,height:1000}})).newPage();
const err=[];p.on("pageerror",e=>err.push(e.message));p.on("dialog",d=>d.accept());
const menu=fs.readFileSync(path.join(ROOT,"data/menu.json"),"utf8");
await p.route("**/vendor/supabase-js-*/supabase.js",r=>r.fulfill({contentType:"application/javascript",body:"window.__MENU="+menu+";"+fs.readFileSync(path.join(ROOT,"pruebas-navegador/supabase-falso.js"),"utf8")}));
const pin=async(e,c)=>{for(const k of c)await p.click(`#pad [data-k="${k}"]`);};
// Para cobrar se piden los datos del cliente (nombre y teléfono)
const cliente=async()=>{if(await p.isVisible("#cliDlg")){await p.fill("#cQ","04141112233");await p.waitForSelector("#cName:visible, #cFicha:visible");if(await p.isVisible("#cName"))await p.fill("#cName","Cliente Prueba");await p.click("#cOk");await p.waitForSelector("#payDlg[open]");}};
await p.goto("http://localhost:8795/pos.html");await p.fill("#devEmail","a@b.c");await p.fill("#devPass","x");await p.click("#device button");
await pin(2,"2222");await p.waitForSelector("#tablesView:not(.hidden)");await p.waitForTimeout(400);
if(await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
await p.click("#btnCaja");await p.waitForTimeout(200);await p.click("#openCash");await p.waitForTimeout(300);await p.click("#cashClose").catch(()=>{});
// (en Tokio: en la Feria los datos se piden al abrir la mesa)
await p.click('#areas [data-area="Tokio"]');await p.click('#areaBody [data-table] .num:text-is("2")');await p.waitForSelector("#orderView:not(.hidden)");
await p.click('#cats button:has-text("Entradas")');await p.click('#dishes button:has-text("Gyozas")');await p.click("#send");await p.waitForTimeout(300);
await p.click("#pay");await p.waitForTimeout(300);
// Datos del cliente obligatorios al cobrar: sin nombre y teléfono no deja seguir
ok(await p.isVisible("#cliDlg")&&(await p.textContent("#cTitle"))==="Datos del cliente para cobrar"&&!(await p.isVisible("#payDlg")),"al cobrar sin cliente, primero pide sus datos");
const selloBloqueado=async()=>await p.isDisabled("#selloChk")&&!(await p.isChecked("#selloChk"));
await p.fill("#cQ","Cliente Prueba");await p.waitForSelector("#cRes [data-nuevo]");await p.click("#cRes [data-nuevo]");
ok(await p.inputValue("#cName")==="Cliente Prueba","«registrar cliente nuevo» lleva lo que se buscó al nombre");
await p.click("#cOk");await p.waitForTimeout(200);
ok(/teléfono/.test(await p.textContent("#cErr"))&&await p.isVisible("#cliDlg"),"sin teléfono no deja seguir");
await p.fill("#cPhone","0414-111.22.33");await p.click("#cOk");await p.waitForSelector("#payDlg[open]");
ok(await p.evaluate(()=>{const o=window.__S.orders.find(x=>x.id===cur.order);return !!o.client&&o.client.phone==="04141112233"&&o.client.name==="Cliente Prueba";}),"con nombre y teléfono los guarda en el pedido y abre el cobro");
ok(await selloBloqueado(),"con menos de Ref 20 la casilla del sello no se puede marcar");
await p.screenshot({path:process.env.CAPTURA_SELLO||"/dev/null"}).catch(()=>{});
await p.click('#payMethods [data-m="punto_juridico"]');
const full=await p.inputValue("#payLines .amt");const half=(Number(full)/2).toFixed(2);
await p.fill("#payLines .amt",half);await p.locator("#payLines .amt").dispatchEvent("input");
const a1=await p.textContent("#payLines [data-after]");
await p.click("#payLines [data-again]");await p.waitForTimeout(200);
const v2=await p.locator("#payLines .amt").nth(1).inputValue();const a2=await p.locator("#payLines [data-after]").nth(1).textContent();
ok(/^Quedan Bs 144,37/.test(a1),"después del primer pase dice cuánto queda en Bs ("+a1+")");
ok(v2==="144.37"&&Number(half)+Number(v2)===Number(full),"«+ Otro pase» pone exactamente lo que falta en Bs: "+half+" + "+v2+" = "+full);
ok(a2==="Cubre todo ✓"&&(await p.textContent("#payRest"))==="✓","con los dos pases la cuenta queda completa");
await p.click("#payOk");await p.waitForTimeout(400);
ok(await p.evaluate(()=>window.__S.payments.filter(x=>x.method==="punto_juridico").length===2),"se registran los dos pases de punto");
// En la tablet (1280×700): con un billete grande aparece «¿Cómo le das el vuelto?» (el pie crece) y el pago sigue a la vista
await p.setViewportSize({width:1280,height:700});
await p.click('#areas [data-area="Feria"]');await p.click('#areaBody [data-table] .num:text-is("4")');await p.waitForSelector("#orderView:not(.hidden)"); await feriaCliente(p);
await p.click('#cats button:has-text("Entradas")');await p.click('#dishes button:has-text("Gyozas")');await p.click("#send");await p.waitForTimeout(300);
await p.click("#pay");await p.waitForTimeout(300);await cliente();await p.click('#payMethods [data-m="efectivo_usd"]');await p.waitForTimeout(200);
const sinVuelto=await p.isHidden("#changeBox");
await p.$eval('#payLines [data-bill="20"]',x=>x.click());await p.waitForTimeout(250);
// (con el pie debajo, el pago queda encima de él; con el cobro en dos columnas —d4— el pie va a la derecha y no se cruzan; el pago se ve entero)
const vis=await p.evaluate(()=>{const e=document.querySelector("#payLines .pay"),l=e.getBoundingClientRect(),f=document.querySelector("#payDlg .payfoot").getBoundingClientRect();
  const tapa=l.left<f.right&&f.left<l.right&&l.top<f.bottom&&f.top<l.bottom-1,encima=(x,y)=>e.contains(document.elementFromPoint(x,y));
  return !tapa&&l.top>=0&&l.bottom<=innerHeight&&encima(l.left+12,l.top+6)&&encima(l.left+12,l.bottom-6);});
ok(sinVuelto&&await p.isVisible("#changeBox")&&vis,"en la tablet, al aparecer «¿Cómo le das el vuelto?» el pago sigue a la vista (no lo tapa el pie)");
await p.click("#payCancel");
// Promoción de hoy (Gestión): la caja muestra el precio con la promo y el servidor lo cobra así
await p.evaluate(()=>{window.__PROMOS=[{name:"Happy hour",percent:20,start:"00:00",end:"23:59",dish_ids:[],category_ids:[1]}];loadPromos();});
await p.click("#back");await p.waitForTimeout(300);
await p.click('#areas [data-area="Feria"]');await p.click('#areaBody [data-table] .num:text-is("5")');await p.waitForSelector("#orderView:not(.hidden)"); await feriaCliente(p);
await p.click('#cats button:has-text("Entradas")');await p.waitForTimeout(150);
ok(/Happy hour -20 %/.test(await p.textContent('#dishes button:has-text("Gyozas")'))&&/Ref 4,00/.test(await p.textContent('#dishes button:has-text("Gyozas")')),"el plato en promoción lo dice y muestra el precio con la promo (Ref 5 → Ref 4)");
await p.click('#dishes button:has-text("Gyozas")');
ok(/Happy hour -20 %/.test(await p.textContent("#lines .line.new"))&&/Ref 4,00/.test(await p.textContent("#lines .line.new")),"antes de enviar, la cuenta ya muestra el precio con la promo");
await p.click("#send");await p.waitForTimeout(400);
ok(await p.evaluate(()=>{const i=window.__S.items.filter(x=>x.name==="Gyozas").pop();return i.unit_price===4&&i.promo==="Happy hour -20 %";})&&/Happy hour -20 %/.test(await p.textContent("#lines")),"al enviar queda cobrado con la promo y la línea lo dice");
await p.evaluate(()=>{window.__PROMOS=[];loadPromos();});
// Tarjeta de puntos: desde Ref 20 la casilla «Tarjeta entregada» se resalta; «Canje» deja el premio (2 bebidas) en Ref 0
await p.click("#back");await p.waitForTimeout(300);
await p.click('#areas [data-area="Feria"]');await p.click('#areaBody [data-table] .num:text-is("6")');await p.waitForSelector("#orderView:not(.hidden)"); await feriaCliente(p);
await p.click('#cats button:has-text("Entradas")');for(let k=0;k<4;k++){await p.click('#dishes button:has-text("Gyozas")');await p.waitForTimeout(60);}
await p.click('#cats button:has-text("Bebidas")');for(let k=0;k<3;k++){await p.click('#dishes button:has-text("Limonada rosa")');await p.waitForTimeout(60);}
await p.click("#send");await p.waitForTimeout(400);
await p.click("#pay");await p.waitForTimeout(300);await cliente();
ok(await p.isVisible("#selloBox")&&await p.evaluate(()=>document.getElementById("selloBox").classList.contains("lleva"))&&/lleva sello/.test(await p.textContent("#selloHint")),
  "con Ref 20 o más la casilla «Tarjeta entregada» se resalta: «Esta compra lleva sello»");
const total0=await p.textContent("#payTotal");
await p.click("#canjeBtn");await p.waitForSelector("#canjeDlg[open]");
ok(await p.isDisabled("#canjeOk")&&/2 bebidas/.test(await p.textContent("#canjeList"))&&!/Gyozas/.test(await p.textContent("#canjeList")),"el canje solo ofrece lo que entra en el premio (las bebidas) y empieza sin nada elegido");
await p.click('#canjeList [data-cj="1"]');await p.click('#canjeList [data-cj="1"]');await p.click('#canjeList [data-cj="1"]');
ok(/El premio es de 2 bebidas/.test(await p.textContent("#canjeErr"))&&(await p.textContent("#canjeOk"))==="Canjear 2 bebidas"&&!(await p.isDisabled("#canjeOk")),"no deja pasar de 2 bebidas y con 2 se puede canjear");
await p.click("#canjeOk");await p.waitForTimeout(700);
const total1=await p.textContent("#payTotal");
ok(await p.evaluate(()=>window.__canje&&window.__canje.premio==="bebida"&&window.__S.items.filter(i=>i.canje&&i.unit_price===0).reduce((s,i)=>s+i.qty,0)===2),"las 2 limonadas quedan en Ref 0 (la tercera sigue a su precio)");
ok(await p.isVisible("#payDlg")&&total0!==total1&&/Canje ✓/.test(await p.textContent("#canjeBtn")),"el cobro se vuelve a abrir con el total sin el premio ("+total0+" → "+total1+")");
await p.check("#selloChk");
ok(await p.evaluate(()=>document.getElementById("selloBox").classList.contains("marcada")),"al marcar la casilla queda en verde: «Se anota un sello en esta compra»");
await p.click('#payMethods [data-m="yummy"]');await p.waitForTimeout(200);
ok(await selloBloqueado(),"si se cobra con Yummy, la casilla del sello se desmarca y se apaga");
await p.click("#payLines .del");await p.waitForTimeout(200);
ok(!(await p.isDisabled("#selloChk")),"al quitar el pago de Yummy la casilla vuelve");
await p.check("#selloChk");
await p.click('#payMethods [data-m="punto_juridico"]');await p.waitForTimeout(200);await p.click("#payOk");await p.waitForTimeout(500);
ok(await p.evaluate(()=>window.__sello===true),"al cobrar se manda «Tarjeta entregada» con el pago");
// Quien viene solo a canjear su premio: la cuenta queda en Ref 0 y se cierra sin pago
if(await p.isVisible("#back"))await p.click("#back");await p.waitForSelector("#tablesView:not(.hidden)");await p.waitForTimeout(300);
await p.click('#areas [data-area="Feria"]');await p.click('#areaBody [data-table] .num:text-is("9")');await p.waitForSelector("#orderView:not(.hidden)"); await feriaCliente(p);
await p.click('#cats button:has-text("Bebidas")');for(let k=0;k<2;k++){await p.click('#dishes button:has-text("Limonada rosa")');await p.waitForTimeout(60);}
await p.click("#send");await p.waitForTimeout(400);
await p.click("#pay");await p.waitForTimeout(300);await cliente();
ok(await p.isDisabled("#payOk")&&(await p.textContent("#payOk"))==="Confirmar cobro","con saldo, sin elegir cómo paga no deja confirmar");
await p.click("#canjeBtn");await p.waitForSelector("#canjeDlg[open]");
await p.click('#canjeList [data-cj="1"]');await p.click('#canjeList [data-cj="1"]');await p.click("#canjeOk");await p.waitForTimeout(700);
ok(/Ref 0,00/.test(await p.textContent("#payTotal"))&&!(await p.isDisabled("#payOk"))&&(await p.textContent("#payOk"))==="Cerrar cuenta (Ref 0)",
  "con solo el premio la cuenta queda en Ref 0 y el botón dice «Cerrar cuenta (Ref 0)»");
await p.screenshot({path:process.env.CAPTURA_REF0||"/dev/null"}).catch(()=>{});
await p.click("#payOk");await p.waitForTimeout(500);
ok(await p.evaluate(()=>window.__lastPay&&window.__lastPay.payments.length===0&&window.__S.orders.filter(o=>o.status==="cobrada").length>0)&&await p.isVisible("#tablesView"),
  "al tocarlo se cierra sin pago y vuelve a las mesas");
// Pedido de Yummy: no pide datos del cliente y el cobro llega con Yummy puesto por el total
if(await p.isVisible("#back"))await p.click("#back");await p.waitForSelector("#tablesView:not(.hidden)");await p.waitForTimeout(300);
const yid=await p.evaluate(()=>rpc("pos_open_delivery",{p_name:"Cliente Yummy",p_phone:"",p_address:"",p_fee:0,p_channel:"yummy"}));
await p.evaluate((id)=>openOrder(id),yid);await p.waitForSelector("#orderView:not(.hidden)");
await p.click('#cats button:has-text("Entradas")');for(let k=0;k<4;k++){await p.click('#dishes button:has-text("Gyozas")');await p.waitForTimeout(60);}
await p.click("#send");await p.waitForTimeout(300);
await p.click("#pay");await p.waitForTimeout(400);
ok(!(await p.isVisible("#cliDlg"))&&await p.isVisible("#payDlg")&&/Yummy/.test(await p.textContent("#payLines"))&&/Pedido de Yummy/.test(await p.textContent("#payErr"))&&!(await p.isDisabled("#payOk")),
  "un pedido de Yummy no pide datos del cliente y el cobro llega con Yummy por el total");
ok(await selloBloqueado()&&/Yummy no llevan sello/.test(await p.textContent("#selloHint")),"un pedido de Yummy de Ref 20 no lleva sello: la casilla no se puede marcar");
const colorNota=()=>p.evaluate(()=>getComputedStyle(document.getElementById("payErr")).color);
ok(await colorNota()==="rgb(26, 127, 178)","la nota de Yummy sale en azul (informativa), no en rojo de error");
await p.setViewportSize({width:1000,height:1000});await p.waitForTimeout(200);
await p.screenshot({path:process.env.CAPTURA_YUMMY||"/dev/null"}).catch(()=>{});
await p.setViewportSize({width:1280,height:700});await p.waitForTimeout(200);
await p.click("#payOk");await p.waitForTimeout(500);
ok(await p.evaluate((id)=>window.__S.orders.find(o=>o.id===id).status==="cobrada"&&window.__lastPay.payments.length===1&&window.__lastPay.payments[0].method==="yummy",yid),"se cobra con el método Yummy");
await p.click("#btnCaja");await p.waitForTimeout(400);
ok(/Yummy \(por cobrar, no va en la gaveta\)\s*Ref 20,00/.test(await p.textContent("#cashBody")),"en «Caja» el resumen del turno muestra lo de Yummy aparte");
await p.screenshot({path:process.env.CAPTURA_YUMMY_CAJA||"/dev/null"}).catch(()=>{});
await p.click("#cashClose").catch(()=>{});await p.waitForTimeout(200);
// Consumo de un empleado: se puede seguir sin datos del cliente, pero solo cargándolo a su cuenta
if(await p.isVisible("#back"))await p.click("#back");await p.waitForSelector("#tablesView:not(.hidden)");await p.waitForTimeout(300);
await p.click('#areas [data-area="Tokio"]');await p.click('#areaBody [data-table] .num:text-is("3")');await p.waitForSelector("#orderView:not(.hidden)");
await p.click('#cats button:has-text("Entradas")');await p.click('#dishes button:has-text("Gyozas")');await p.click("#send");await p.waitForTimeout(300);
await p.click("#pay");await p.waitForSelector("#cliDlg[open]");
ok(await p.isVisible("#cSkipYummy"),"en los datos del cliente está el botón «Es un pedido de Yummy»");
await p.screenshot({path:process.env.CAPTURA_YUMMY_BOTON||"/dev/null"}).catch(()=>{});
await p.click("#cSkip");await p.waitForSelector("#payDlg[open]");
ok(/solo se puede cargar a la cuenta de un empleado/.test(await p.textContent("#payErr")),"«Es consumo de un empleado» abre el cobro y avisa que solo va a su cuenta");
await p.click('#payMethods [data-m="punto_juridico"]');await p.waitForTimeout(150);await p.click("#payOk");await p.waitForTimeout(300);
ok(/Faltan los datos del cliente/.test(await p.textContent("#payErr"))&&await colorNota()==="rgb(179, 38, 30)"&&await p.isVisible("#payDlg")&&!(await p.evaluate(()=>window.__S.orders.find(x=>x.id===cur.order).status==="cobrada")),"sin datos del cliente no deja cobrar con punto");
await p.click("#payCancel");
ok(err.length===0,"sin errores de JavaScript"+(err.length?": "+err.join(" | "):""));
await b.close();srv.close();if(fallos){console.log(fallos+" prueba(s) fallaron");process.exit(1);}console.log("TODAS LAS PRUEBAS DE COBRO EN VARIOS PASES PASARON");})();
