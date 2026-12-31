/* Supabase falso para probar la app de caja en el navegador sin tocar la base real.
   Imita las funciones (RPC) con datos en memoria; window.__S guarda el estado. */
(function(){
  var menu=window.__MENU, id=100, tables=[];
  [['Feria',20],['Tokio',8],['Edo',5]].forEach(function(a){ for(var n=1;n<=a[1];n++) tables.push({id:++id,area:a[0],number:n}); });
  var S={rate:52.5, session:null, orders:[], items:[], payments:[], jobs:[], staff:[{id:1,name:'Mesera',pin:'1111',cc:false},{id:2,name:'Cajera',pin:'2222',cc:true},{id:3,name:'Ayudante',pin:'3333',cc:false}], alerts:[]};
  window.__S=S;
  function lbl(o){ if(o.kind==='delivery'&&o.channel==='yummy'&&/^\d+$/.test(o.label||'')) return 'Yummy '+o.label; if(o.kind==='delivery') return (o.channel==='yummy'?'Yummy: ':'Delivery: ')+o.label; if(o.kind==='mesa'){ var t=tables.find(function(x){return x.id===o.table_id}); return t.area+' '+t.number;} return 'Para llevar'+(o.label?': '+o.label:''); }
  function tot(o){ var sub=S.items.filter(function(i){return i.order_id===o.id&&i.status!=='anulado'}).reduce(function(s,i){return s+i.qty*i.unit_price},0), d=Math.min(o.discount||0,sub), svc=Math.round((sub-d)*o.service_pct)/100, dl=o.delivery_fee||0; return {subtotal:sub,discount:d,service:svc,delivery:dl,total:sub-d+svc+dl,paid:o.paid||0}; }
  // Clientes (buscador único de la caja): Ana ya vino 3 veces y lleva 2 sellos de la tarjeta de puntos
  S.clientes=[{id:7,name:'Ana Frecuente',phone:'04141234567',doc_id:'V12345678',email:'',acepta:false,visitas:3,gastado:45,sellos:2,canjes:0,suele:['Gyozas','Ramen Gr'],ultima:new Date(Date.now()-2*86400000).toISOString()}];
  function fold(t){ return String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''); }
  function tkey(t){ var d=String(t||'').replace(/\D/g,''); return d.length>=10?d.slice(-10):''; }
  function card(c){ var k=tkey(c.phone); return {id:c.id,name:c.name,tel:k?'0'+k.slice(0,3)+' ••• '+k.slice(-4):null,doc:c.doc_id?c.doc_id.charAt(0)+'-•••'+c.doc_id.slice(-3):null,
    correo:!!c.email,acepta:!!c.acepta,visitas:c.visitas||0,gastado:c.gastado||0,ultima:c.ultima||null,suele:c.suele||[],sellos:c.sellos||0,canjes:c.canjes||0}; }
  // Conteo guiado: insumos de prueba (los de cocina, por lugar y nombre; dos ya se llevaban) y el estado de los conteos
  S.insumos=[{id:11,nombre:'Aceite de sésamo',paquete:400,unidad:'ml',zona:'cocina',lugar:'nevera',stock:0,activo:false},
    {id:12,nombre:'Queso crema',paquete:1,unidad:'kg',zona:'cocina',lugar:'nevera',stock:3,activo:true,precio:8},
    {id:13,nombre:'Mozarrela',paquete:1,unidad:'kg',zona:'cocina',lugar:'congelador',stock:2,activo:true,precio:9},
    {id:14,nombre:'Wakame',paquete:1,unidad:'kg',zona:'cocina',lugar:'despensa',stock:0,activo:false},
    {id:15,nombre:'Palillo de banderilla',paquete:100,unidad:'unidad',zona:'cocina',lugar:null,stock:0,activo:false},
    {id:16,nombre:'Huevos',paquete:1,unidad:'unidad',zona:'cocina',lugar:null,stock:0,activo:false},
    {id:21,nombre:'Vaso 16 oz',paquete:50,unidad:'unidad',zona:'afuera',lugar:'barra',stock:120,activo:true,precio:5},
    {id:22,nombre:'Envase bambú gr',paquete:25,unidad:'unidad',zona:'afuera',lugar:null,stock:0,activo:false}];
  function cnt(){ return S.conteo||(S.conteo={n:0,lista:[],ultimo:{}}); }
  function cntAb(z){ return cnt().lista.find(function(c){return c.zona===z&&c.estado==='abierto'}); }
  function cntOrd(l){ return {nevera:1,congelador:2,despensa:3,barra:4,otro:5}[l]||6; }
  function cntIns(z){ return S.insumos.filter(function(i){return i.zona===z}).sort(function(x,y){ return cntOrd(x.lugar)-cntOrd(y.lugar)||x.nombre.localeCompare(y.nombre,'es'); }); }
  function cntItems(c){ return cntIns(c.zona).map(function(i){ var l=c.lineas[i.id]||{};
    return {id:i.id,nombre:i.nombre,paquete:i.paquete,unidad:i.unidad,lugar:i.lugar,estado:l.estado||null,cerrados:l.cerrados==null?null:l.cerrados,suelto:l.suelto==null?null:l.suelto,total:l.total==null?null:l.total}; }); }
  function cntRes(c){ var its=cntIns(c.zona), L=function(i){return c.lineas[i.id]||{}}, mini=function(i){return {id:i.id,nombre:i.nombre,lugar:i.lugar}};
    var dif=its.filter(function(i){var l=L(i); return l.estado==='contado'&&i.activo&&Math.abs(l.total-i.stock)>=0.1*Math.max(i.stock,l.total)&&Math.abs(l.total-i.stock)*(i.precio||0)/i.paquete>=1;})
      .map(function(i){var l=L(i); return {id:i.id,nombre:i.nombre,unidad:i.unidad,sistema:i.stock,contado:l.total,diferencia:l.total-i.stock,valor:Math.round(Math.abs(l.total-i.stock)*(i.precio||0)/i.paquete*100)/100};})
      .sort(function(x,y){return y.valor-x.valor;});
    return {id:c.id,zona:c.zona,estado:c.estado,total:its.length,contados:its.filter(function(i){return L(i).estado==='contado'}).length,
      en_cero:its.filter(function(i){return L(i).estado==='contado'&&L(i).total===0}).length,
      no_encontrados:its.filter(function(i){return L(i).estado==='no_encontrado'}).map(mini),sin_anotar:its.filter(function(i){return !L(i).estado}).map(mini),
      primer_conteo:its.filter(function(i){return L(i).estado==='contado'&&!i.activo}).length,diferencias:dif,minutos:3,empezado_at:c.at,por:'Cajera'}; }
  function auth(a){ var e=S.staff.find(function(x){return x.id===a.p_emp}); if(!e||e.pin!==a.p_pin) throw {message:'PIN incorrecto. Vuelve a entrar.'}; return e; }
  // Lo que el puente dijo que todavía tiene por subir (pos_offline_pendientes, 31/12): S.pendLaptop = [{uuid, type, order:{id, table_id, label},
  // trabada, error, made (hora de la laptop, ms), visto (primera vez que la base lo supo, ms), rep (último aviso, ms)}].
  // Como pos_offline_frena y pos_offline_bloqueo: la cuenta misma; por la mesa, las cuentas abiertas antes de que la base lo supiera
  // y, las de después, solo mientras la laptop lo sube (avisó hace menos de 5 min y no está trabado). Lo soltado no frena.
  function frena(oid){ var o=S.orders.find(function(x){return x.id===oid}), ab=o&&o.opened_at?Date.parse(o.opened_at):Date.now(), lib=(S.liberadas||{})[oid]||[];
    return (S.pendLaptop||[]).filter(function(e){ var x=e.order||{}, visto=e.visto||0, rep=e.rep||Date.now();
      if(e.uuid&&lib.indexOf(e.uuid)>=0) return false;
      return x.id===oid||!!(o&&o.table_id&&x.table_id===o.table_id&&(ab<visto||(!e.trabada&&Date.now()-rep<300000))); }); }
  function porSubir(oid,para){ var f=frena(oid); if(!f.length) return;
    var tr=f.filter(function(e){return e.trabada}).sort(function(a,b){return (b.type==='pago')-(a.type==='pago')||(a.visto||0)-(b.visto||0)});
    if(tr.length){ var t=tr[0], pago=t.type==='pago', hh=t.made?new Date(t.made).toLocaleTimeString('es-VE',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'America/Caracas'}):'';
      throw {message:'La laptop NO pudo subir '+(pago?'el cobro':'platos')+' de «'+((t.order||{}).label||'esta cuenta')+'» '+(pago?'hecho':'pedidos')+' sin internet'+(hh?' ('+hh+')':'')+
        ': la base '+(pago?'lo':'los')+' rechazó («'+(t.error||'sin detalle')+'»)'+(tr.length>1?' (y '+(tr.length-1)+' más)':'')+'. '+
        (pago?'No cobres esta cuenta hasta revisarlo: ':para==='precuenta'?'La precuenta saldría sin ellos: ':'Si se cobra ahora, quedarían sin cobrar: ')+
        'arregla lo que dice ese mensaje (la laptop lo vuelve a intentar sola)'+(pago?'':' o anótalos en la cuenta')+' y, ya revisado, la cajera toca «Cobrar» y «Ya lo revisé: cobrar igual».'}; }
    if(f.some(function(e){return e.type==='pago'})) throw {message:'Esta cuenta ya se cobró sin internet, por la laptop, y la laptop todavía no lo sube: no la cobres otra vez. Espera a que la laptop termine de subirlo (tiene que estar encendida y con internet).'};
    throw {message:'Esta cuenta tiene platos pedidos sin internet, por la laptop, que todavía no se suben: '+(para==='precuenta'?'la precuenta saldría sin ellos. ':'si se cobra ahora, quedarían sin cobrar. ')+'Espera a que la laptop termine de subirlos (tiene que estar encendida y con internet).'}; }
  function splitTot(o){ if(!o.split||o.split.n<2) return []; var t=tot(o), units=[]; S.items.filter(function(i){return i.order_id===o.id&&i.status!=='anulado'}).forEach(function(i){ var u=o.split.units[i.id]||[]; for(var k=0;k<Math.ceil(i.qty);k++) units.push({p:u[k]||0,price:i.unit_price*Math.min(1,i.qty-k)}); });
    var free=units.some(function(u){return !u.p}), last=0; units.forEach(function(u){ if(u.p>last) last=u.p; }); var list=[]; for(var p=1;p<=o.split.n;p++) list.push(p); if(free) list.push(0); var acc=0;
    return list.map(function(p){ var s=units.filter(function(u){return u.p===p}).reduce(function(a,u){return a+u.price},0), d=t.subtotal?Math.round(t.discount*s/t.subtotal*100)/100:0, sv=Math.round((s-d)*o.service_pct)/100, tt=Math.round((s-d+sv)*100)/100; if(p===last&&p>0&&!free) tt=Math.round((t.total-acc)*100)/100; acc+=tt;
      var pd=S.payments.filter(function(x){return x.order_id===o.id&&x.person===p}).reduce(function(a,x){return a+x.amount_ref},0); return {person:p,subtotal:s,discount:d,service:sv,delivery:0,total:tt,paid:pd}; }); }
  var R={
    pos_mark_status:function(a){ auth(a); var ev=(S.marks||[]).filter(function(m){return m.emp===a.p_emp;}); var last=ev.length?ev[ev.length-1].kind:null; return {name:'X',events:ev.map(function(m){return {kind:m.kind,at:m.at};}),next:!last||last==='out'?['in']:last==='break_start'?['break_end']:['break_start','out']}; },
    pos_mark:function(a){ auth(a); (S.marks=S.marks||[]).push({emp:a.p_emp,kind:a.p_kind,at:new Date().toISOString()}); return R.pos_mark_status(a); },
    pos_uniform_list:function(a){ auth(a); return S.staff.filter(function(e){ return (S.marks||[]).some(function(m){return m.emp===e.id;}); }).map(function(e){ return {id:e.id,name:e.name,ok:(S.uni||{})[e.id]}; }); },
    pos_uniform_set:function(a){ auth(a); (S.uni=S.uni||{})[a.p_target]=a.p_ok; },
    pos_announcements:function(a){ auth(a); return (S.anns||[]).filter(function(x){ return !(x.read||[]).some(function(r){return r===a.p_emp;}); }); },
    pos_announcement_read:function(a){ auth(a); var x=(S.anns||[]).find(function(y){return y.id===a.p_id;}); if(x) (x.read=x.read||[]).push(a.p_emp); },
    pos_announcement_create:function(a){ auth(a); (S.anns=S.anns||[]).push({id:++id,title:a.p_title,body:a.p_body,by:'Cajera',at:new Date().toISOString(),read:[]}); return id; },
    // Estaciones (window.__STATIONS y window.__STMAP: categoría → estación); sin estación va a la primera
    // Una tarjeta por envío (como pos.sql desde el 30/11, S4): lo agregado después sale aparte («added») con su hora; lo que el
    // pedido lleva en otras estaciones y lo que hay que empacar va en su primera tarjeta
    pos_kitchen:function(a){ a=a||{}; var STS=window.__STATIONS||[], map=window.__STMAP||{}, by={};
      var stOf=function(i){ var d=menu.dishes.find(function(x){return x.id===i.dish_id;}); var s=d&&map[d.category_id]; return STS.some(function(x){return x.id===s;})?s:(STS[0]?STS[0].id:null); };
      var pend=S.items.filter(function(i){ var o=S.orders.find(function(x){return x.id===i.order_id;}); return i.status==='enviado'&&!i.ready_at&&o&&o.status!=='anulada'; });
      pend.forEach(function(i){ if(a.p_station&&stOf(i)!==a.p_station) return; var o=S.orders.find(function(x){return x.id===i.order_id;});
        var added=S.items.some(function(x){return x.order_id===o.id&&(x.status==='enviado'||x.status==='anulado')&&x.sent_at<i.sent_at;});
        (by[o.id+'|'+i.sent_at]=by[o.id+'|'+i.sent_at]||{id:o.id,label:lbl(o),kind:o.kind,day_number:7,feria_num:o.feria_num||null,waiter:'Mesera',first_sent:i.sent_at,sent:i.sent_at,added:added,items:[],others:{},pack:[]}).items.push({id:i.id,name:i.name,variant:i.variant,option:i.option,notes:i.notes,qty:i.qty,sent_at:i.sent_at,
          extra_de:i.extra_de||null,para:(function(){ var pp=i.extra_de&&S.items.find(function(x){return x.id===i.extra_de;}); return pp?pp.qty+' '+pp.name+(pp.variant?' '+pp.variant:''):null; })()}); });
      var cards=Object.keys(by).map(function(k){return by[k];}).sort(function(x,y){ return x.sent<y.sent?-1:x.sent>y.sent?1:x.id-y.id; }), primera={};
      cards.forEach(function(c){ if(primera[c.id]) return; primera[c.id]=true; c.pack=(window.__PACK||{})[c.id]||[];
        if(a.p_station) pend.forEach(function(i){ if(i.order_id===c.id&&stOf(i)!==a.p_station){ var n=(STS.find(function(x){return x.id===stOf(i);})||{}).name; if(n) c.others[n]=(c.others[n]||0)+1; } }); });
      var listos=S.items.filter(function(i){return i.ready_at&&(!a.p_station||stOf(i)===a.p_station);});
      return {now:new Date().toISOString(),station:a.p_station||null,stations:STS.map(function(x){return {id:x.id,name:x.name,pending:pend.filter(function(i){return stOf(i)===x.id;}).length};}),
        orders:cards,recent:listos.map(function(i){return {id:i.id,name:i.name,qty:i.qty,label:'x',minutes:1};}),today:{count:listos.length,avg:1}}; },
    pos_listos:function(){ var by={}; S.items.filter(function(i){return i.status==='enviado';}).forEach(function(i){ var o=S.orders.find(function(x){return x.id===i.order_id;});
        if(!o||o.kind!=='llevar'||o.status==='anulada') return; var b=by[o.id]=by[o.id]||{n:o.day_number||o.id,falta:0,por:0,at:null};
        if(!i.ready_at) b.falta++; else if(!i.served_at){ b.por++; if(!b.at||i.ready_at>b.at) b.at=i.ready_at; } });
      var L=Object.keys(by).map(function(k){return by[k];});
      return {now:new Date().toISOString(),preparando:L.filter(function(b){return b.falta>0;}).map(function(b){return {n:b.n};}),listos:L.filter(function(b){return b.falta===0&&b.por>0;}).map(function(b){return {n:b.n,at:b.at};})}; },
    pos_kitchen_ready:function(a){ var n=0; S.items.forEach(function(i){ var pp=i.extra_de&&S.items.find(function(x){return x.id===i.extra_de;});
      if(a.p_items.indexOf(i.id)>=0||(pp&&a.p_items.indexOf(pp.id)>=0&&pp.sent_at===i.sent_at)){ i.ready_at=a.p_ready?new Date().toISOString():null; i.served_at=null; n++; } }); return n; },
    pos_served:function(a){ auth(a); var n=0; S.items.forEach(function(i){ if(i.order_id===a.p_order&&i.ready_at&&!i.served_at){ i.served_at=new Date().toISOString(); n++; } }); return n; },
    pos_cash_out:function(a){ auth(a); window.__out=a; (S.outs=S.outs||[]).push({id:++id,method:a.p_method,amount:a.p_amount,reason:a.p_reason,by:'Cajera',at:new Date().toISOString(),anulada:null,adelanto:!!a.p_adelanto_de}); },
    // Auditoría del 30/11, K8: anular una salida con motivo (deja de contar; queda tachada con quién y por qué)
    pos_cash_out_void:function(a){ var e=auth(a); if(!e.cc) throw {message:'No tienes permiso para cobrar. Pídele a una cajera autorizada.'};
      var o=(S.outs||[]).find(function(x){return x.id===a.p_payment}); if(!o) throw {message:'Eso no es una salida de caja'}; if(o.anulada) throw {message:'Esa salida ya está anulada'};
      if(String(a.p_reason||'').trim().length<3) throw {message:'Escribe el motivo'}; o.anulada={motivo:a.p_reason,por:e.name,at:new Date().toISOString()}; window.__anulada=a; return {id:o.id}; },
    // Mesa ocupada: window.__ATT[pedido] = {id, name, dev} de quien la atiende (las pruebas simulan otras tablets ahí)
    pos_atender:function(a){ var e=auth(a), A=window.__ATT=window.__ATT||{}, h=A[a.p_order]; (window.__ATTCALLS=window.__ATTCALLS||[]).push(a);
      if(!h||(h.id===a.p_emp&&h.dev===a.p_device)){ A[a.p_order]={id:a.p_emp,name:e.name,dev:a.p_device}; return {ok:true}; }
      if(!a.p_tomar) return {ok:false,por:h.name}; A[a.p_order]={id:a.p_emp,name:e.name,dev:a.p_device}; return {ok:true,quitada_a:h.name}; },
    pos_soltar:function(a){ auth(a); var A=window.__ATT||{}; window.__soltar=a.p_order; if(A[a.p_order]&&A[a.p_order].id===a.p_emp&&A[a.p_order].dev===a.p_device) delete A[a.p_order]; },
    pos_drop_empty:function(a){ auth(a); window.__drop=a.p_order; S.orders=S.orders.filter(function(o){return o.id!==a.p_order}); return true; },
    pos_outside:function(){ return [{id:3,name:'Agua (botella)',unit:'unidad',stock:4,min:6,active:true},{id:7,name:'Bolsa para llevar',unit:'unidad',stock:0,min:20,active:false}]; },
    pos_purchase:function(a){ auth(a); window.__buy=a.p_items; window.__buyPhoto=a.p_photo||null; return a.p_items.length; },
    pos_tabs_list:function(){ return [{id:11,name:'Ana',full_name:'Ana Prueba',balance:50,limit:100},{id:1,name:'Mesera',full_name:'Mesera Prueba',balance:100,limit:100}]; },
    pos_tab_pay:function(a){ auth(a); window.__tabPay=a; return {paid:a.p_payments[0].amount, balance:30}; },
    pos_device_hello:function(a){ window.__hello=a; return 'Tablet 3'; },
    pos_incoming_list:function(a){ return a.p_source==='binance'?{rows:[{id:7,tx_id:'M_123456789',amount:44,currency:'USDT',payer:'Cliente Prueba',note:'mesa 3',received_at:new Date(Date.now()-180000).toISOString()},{id:8,tx_id:'M_99',amount:12.5,currency:'USDT',payer:'',note:'',received_at:new Date(Date.now()-3600e3).toISOString()}],checked_at:new Date(Date.now()-40000).toISOString(),error:''}:a.p_source==='paypal'&&window.__PP?{rows:window.__PP,checked_at:new Date(Date.now()-40000).toISOString(),error:''}:{rows:[],checked_at:null,error:null}; },
    pos_staff:function(){return S.staff.map(function(e){return {id:e.id,name:e.name}})},
    pos_solicitudes:function(){ return {on:false,lista:[]}; },   // modo evento apagado (como en producción un día normal)
    pos_notas:function(){ var g=((window.__MENU||{}).dishes||[]).find(function(d){return /gyozas/i.test(d.name)}), pl={}; if(g) pl[g.id]=['bien doradas','sin salsa']; return {platos:pl,todas:['sin picante','poco picante','sin cebollín']}; },
    pos_pin_login:function(a){ var es=S.staff.filter(function(x){return x.pin===a.p_pin}); if(es.length>1) return {ok:false,elegir:true,error:'Ese PIN lo tienen dos personas: toca tu nombre'}; if(!es.length) return {ok:false,error:'PIN incorrecto'}; S.entradas=(S.entradas||0)+(a.p_entrar===false?0:1); return {ok:true,id:es[0].id,name:es[0].name,can_charge:es[0].cc,es_caja:!!es[0].cc}; },
    pos_check_pin:function(a){ var e=S.staff.find(function(x){return x.id===a.p_emp}); return e&&e.pin===a.p_pin?{ok:true,name:e.name,can_charge:e.cc,es_caja:!!e.cc}:{ok:false,error:'PIN incorrecto'}; },
    pos_state:function(){ return {bridge_seen:(window.__BRIDGE!==undefined?window.__BRIDGE:new Date().toISOString()),entregar:S.orders.filter(function(o){ if((o.kind!=='llevar'&&o.kind!=='delivery')||o.status!=='cobrada') return false; var its=S.items.filter(function(i){return i.order_id===o.id&&i.status==='enviado';}); return its.length&&its.every(function(i){return i.ready_at;})&&its.some(function(i){return !i.served_at;}); }).map(function(o){return {id:o.id,n:o.day_number||o.id,label:o.kind==='delivery'?lbl(o):o.label||'Para llevar',kind:o.kind,at:new Date().toISOString()};}),printer_error:0,rate:S.rate, rate_date:S.rate_date||new Date(Date.now()-4*3600e3).toISOString().slice(0,10), rate_vieja:!!S.rate_vieja, service_pct:10, session:S.session, tables:tables,
      orders:S.orders.filter(function(o){return o.status==='abierta'}).map(function(o){return {id:o.id,kind:o.kind,table_id:o.table_id,label:lbl(o),opened_at:o.opened_at,opened_by:'Mesera',opened_by_id:o.opened_by_id||null,feria_num:o.feria_num||null,customer:o.kind==='mesa'&&o.label?o.label:null,total:tot(o).total,paid:o.paid||0,precuenta_at:o.precuenta_at||null,pending:S.items.filter(function(i){return i.order_id===o.id&&i.status==='pendiente'}).length,atiende:(window.__ATT||{})[o.id]||null,items:1,day_number:o.day_number||null,ready:S.items.filter(function(i){return i.order_id===o.id&&i.ready_at&&!i.served_at&&!i.extra_de;}).length,ready_x:S.items.filter(function(i){return i.order_id===o.id&&i.ready_at&&!i.served_at&&i.extra_de;}).length}}), printer_backlog:0, printer_oldest:null, alerts:S.alerts, low_stock:[{name:'Agua (botella)',stock:4,min:6,unit:'unidad'}]}; },
    pos_alerts_seen:function(a){ auth(a); S.alerts=[]; },
    pos_cash_preview:function(a){ auth(a); return {preview:true,recipients:'cierre@ejemplo.test',session:{opened_at:new Date().toISOString(),closed_at:new Date().toISOString(),opened_by:'Cajera',closed_by:'Cajera',opening_usd:20,opening_bs:0,expected:{efectivo_usd:36.5,zelle:0},counted:a.p_counted,notes:a.p_notes},rate:52.5,totals:{orders:1,cancelled:0,sales:15,discounts:0,service:1.5,delivery:0,total:16.5},methods:[{method:'efectivo_usd',currency:'REF',amount:16.5,amount_ref:16.5,count:1}],cashiers:[{name:'Cajera',method:'efectivo_usd',count:1,amount:16.5,amount_ref:16.5}],off_caja:S.payments.filter(function(p){return p.device!=='Caja'}).map(function(p){return {order:'Feria 3',by:'Cajera',device:p.device,method:p.method,amount:p.amount,at:new Date().toISOString()}}),by_kind:[],tops:{day:[],week:[],month:[]},staff:[],hours:[],dishes:[],voids:[],discounts:[],cancelled:[],orders:[]}; },
    pos_order:function(a){ var o=S.orders.find(function(x){return x.id===a.p_order}); return {id:o.id,kind:o.kind,table_id:o.table_id,label:lbl(o),status:o.status,opened_by_id:o.opened_by_id||null,service_pct:o.service_pct,discount_reason:o.discount_reason||'',opened_at:o.opened_at,customer:o.label,client:o.client||null,sin_datos:o.sin_datos||'',sin_juego:!!o.sin_juego,phone:o.phone||'',address:o.address||'',delivery_fee:o.delivery_fee||0,precuenta_at:o.precuenta_at||null,precuenta_vieja:o.precuenta_vieja||null,day_number:o.day_number||null,feria_num:o.feria_num||null,opened_by:'Mesera',totals:tot(o),
      items:S.items.filter(function(i){return i.order_id===o.id}), sello:!!o.sello, split:o.split||null, channel:o.channel||'propio', split_totals:splitTot(o), payments:S.payments.filter(function(p){return p.order_id===o.id})}; },
    pos_set_split:function(a){ auth(a); var o=S.orders.find(function(x){return x.id===a.p_order}); o.split=a.p_split&&a.p_split.n>=2?a.p_split:null; window.__split=o.split; },
    pos_open:function(a){ auth(a); if(a.p_table){ var ex=S.orders.find(function(o){return o.table_id===a.p_table&&o.status==='abierta'}); if(ex) return ex.id; }
      var o={id:++id,kind:a.p_table?'mesa':'llevar',table_id:a.p_table||null,label:a.p_label||'',status:'abierta',service_pct:a.p_table?10:0,opened_at:new Date().toISOString(),opened_by_id:a.p_emp||null}; S.orders.push(o); return o.id; },
    menu_promos:function(){ return window.__PROMOS||[]; },
    pos_meta:function(a){ var e=auth(a); if(!e.cc) throw {message:'No tienes permiso para cobrar. Pídele a una cajera autorizada.'}; window.__metaCalls=(window.__metaCalls||0)+1;
      return window.__META||{dia:new Date().toISOString().slice(0,10),meta:450,vendido:320,pedidos:18,promedio:448.5,dias:8,pct:0}; },
    pos_add:function(a){ auth(a); var ids=[], env0=a.p_items&&a.p_items[0]&&a.p_items[0].envio;
      if(env0&&S.items.some(function(i){return i.order_id===a.p_order&&i.envio===env0;})) return 0;   // con el mismo número de envío no se repite (como pos_add_core)
      a.p_items.forEach(function(it){ var d=menu.dishes.find(function(x){return x.id===it.dish_id}); var p=d.price;
      var par=null; if(it.extra_de!=null){ par=ids[it.extra_de]; if(!par) throw {message:'El extra no tiene plato'}; } else if(it.extra_de_item) par=it.extra_de_item; if(d.variants&&d.variants.length){ var v=d.variants.find(function(x){return x.label===it.variant}); if(!v) throw {message:'Elige el tamaño de '+d.name}; p=v.price; }
      var pr=(window.__PROMOS||[]).find(function(x){return (x.dish_ids||[]).indexOf(d.id)>=0||(x.category_ids||[]).indexOf(d.category_id)>=0;}), lp=p; if(pr) p=Math.round(p*(1-pr.percent/100)*100)/100;
      S.items.push({id:++id,order_id:a.p_order,dish_id:d.id,name:d.name,variant:it.variant||'',option:it.option||'',notes:it.notes||'',qty:it.qty,unit_price:p,list_price:lp,promo:pr?pr.name+' -'+pr.percent+' %':'',status:'pendiente',extra_de:par,envio:it.envio||null}); ids.push(id); }); return a.p_items.length; },
    pos_send:function(a){ auth(a); var n=0, t=new Date(Date.now()-60000).toISOString(); S.items.forEach(function(i){ if(i.order_id===a.p_order&&i.status==='pendiente'){i.status='enviado';i.sent_at=t;n++;} });
      var o=S.orders.find(function(x){return x.id===a.p_order}); if(n&&o&&o.precuenta_at){ o.precuenta_vieja=o.precuenta_at; o.precuenta_at=null; } S.jobs.push('cocina'); return n; },
    // Anotar y enviar en un solo paso (S3); con el mismo número de envío no se repite
    pos_enviar:function(a){ auth(a); var env=a.p_items&&a.p_items[0]&&a.p_items[0].envio, ya=!!env&&S.items.some(function(i){return i.order_id===a.p_order&&i.envio===env;});
      (window.__ENVIAR=window.__ENVIAR||[]).push(a);
      if(!ya&&(a.p_items||[]).length) R.pos_add(a);
      var pl=S.items.filter(function(i){return i.order_id===a.p_order&&i.status==='pendiente';}), n=R.pos_send(a);
      if(!n&&ya){ var its=S.items.filter(function(i){return i.order_id===a.p_order&&i.envio===env;}); return {n:its.length,platos:its.filter(function(i){return !i.extra_de;}).length,extras:its.filter(function(i){return i.extra_de;}).length,ya:true}; }
      return {n:n,platos:n?pl.filter(function(i){return !i.extra_de;}).length:0,extras:n?pl.filter(function(i){return i.extra_de;}).length:0,ya:false}; },
    // Cambiar un plato «sin enviar» (S1)
    pos_item_edit:function(a){ auth(a); var i=S.items.find(function(x){return x.id===a.p_item;}); if(!i) throw {message:'Plato no encontrado'};
      if(i.status!=='pendiente') throw {message:'Ese plato ya salió a cocina: para cambiarlo, anúlalo con motivo'}; if(!(a.p_qty>0&&a.p_qty<=99)) throw {message:'Cantidad no válida'};
      S.items.forEach(function(x){ if(x.extra_de===i.id&&x.status==='pendiente'&&x.qty===i.qty) x.qty=a.p_qty; }); i.qty=a.p_qty; i.notes=String(a.p_notes||'').trim(); window.__edit=a; return 1; },
    pos_void:function(a){ auth(a); var i=S.items.find(function(x){return x.id===a.p_item}); var kids=S.items.filter(function(x){return x.extra_de===i.id&&x.status!=='anulado';});
      var quitar=function(x){ S.items.splice(S.items.indexOf(x),1); };
      if(i.status==='pendiente'){ kids.forEach(function(k){ if(k.status==='pendiente') quitar(k); }); quitar(i); return 'quitado'; }
      if((a.p_reason||'').length<3) throw {message:'Escribe el motivo'}; i.status='anulado'; i.void_reason=a.p_reason;
      kids.forEach(function(k){ if(k.status==='pendiente') quitar(k); else { k.status='anulado'; k.void_reason=a.p_reason; } }); return 'anulado'; },
    pos_discount:function(a){ auth(a); var o=S.orders.find(function(x){return x.id===a.p_order}); o.discount=a.p_amount; o.discount_reason=a.p_reason; },
    // «Ya lo revisé: cobrar igual» (pos_offline_liberar): quien puede cobrar suelta lo que frena esa cuenta; queda quién y se avisa al dueño
    pos_offline_liberar:function(a){ var e=auth(a); if(!e.cc) throw {message:'No tienes permiso para cobrar. Pídele a una cajera autorizada.'};
      var ids=frena(a.p_order).map(function(x){return x.uuid}); if(!ids.length) return {liberadas:0,uuids:[]};
      S.liberadas=S.liberadas||{}; S.liberadas[a.p_order]=(S.liberadas[a.p_order]||[]).concat(ids);
      (S.liberaciones=S.liberaciones||[]).push({order_id:a.p_order,emp:e.id,uuids:ids,at:new Date().toISOString()});
      (S.alertas=S.alertas||[]).push({clave:'sinred-liberada-'+a.p_order+'-'+ids[0],por:e.name});
      return {liberadas:ids.length,uuids:ids}; },
    pos_precuenta:function(a){ auth(a); porSubir(a.p_order,'precuenta'); var o=S.orders.find(function(x){return x.id===a.p_order}); o.precuenta_at=new Date().toISOString(); o.precuenta_vieja=null; S.jobs.push('caja'); window.__precuentas=(window.__precuentas||0)+1; },
    pos_customer_search:function(a){ auth(a); var q=String(a.p_q||'').trim(), dig=q.replace(/\D/g,''), tel=dig.replace(/^(58|0)/,''), pal=fold(q).split(/[^a-z0-9]+/).filter(function(w){return w.length>=2});
      if(q.length<3) return []; window.__busquedas=(window.__busquedas||0)+1;
      return S.clientes.filter(function(c){ return (tel.length>=4&&tkey(c.phone).indexOf(tel)>=0)||(dig.length>=4&&String(c.doc_id||'').replace(/\D/g,'').indexOf(dig)>=0)||
        (dig.length<4&&pal.length&&pal.every(function(w){return fold(c.name).indexOf(w)>=0})); }).slice(0,6).map(card); },
    pos_customer_ficha:function(a){ auth(a); var c=S.clientes.find(function(x){return x.id===a.p_id}); return c?card(c):null; },
    pos_set_customer:function(a){ auth(a); var o=S.orders.find(function(x){return x.id===a.p_order}), c=null, por='';
      var doc=String(a.p_doc||'').toUpperCase().replace(/[\s.\-]/g,''), k=tkey(a.p_phone), tel=String(a.p_phone||'').replace(/[^0-9+]/g,'');
      if(a.p_customer){ c=S.clientes.find(function(x){return x.id===a.p_customer}); if(!c) throw {message:'Ese cliente ya no está: búscalo otra vez'}; }
      else { if(doc) c=S.clientes.find(function(x){return x.doc_id===doc}); if(c) por='cedula';
        if(!c&&k&&a.p_modo!=='nuevo'){ c=S.clientes.find(function(x){return tkey(x.phone)===k}); if(c) por='telefono'; }
        if(c&&a.p_modo==='revisar') return {conflicto:card(c),por:por}; }
      if(!c){ c={id:900+o.id,name:'',phone:'',doc_id:doc||null,email:'',acepta:false}; S.clientes.push(c); }
      c.name=String(a.p_name||'').trim(); if(tel) c.phone=tel; if(doc&&!c.doc_id) c.doc_id=doc; if(a.p_email) c.email=a.p_email; if(a.p_consent) c.acepta=true;
      window.__cliente=a; o.client={id:c.id,name:c.name,phone:c.phone,doc_id:c.doc_id||'',email:c.email}; return {id:c.id}; },
    pos_customer_by_phone:function(a){ auth(a); return String(a.p_phone).replace(/\D/g,'').slice(-10)==='4141234567' ? {id:7,name:'Ana Frecuente',address:'Calle 2, casa azul',notes:'',orders:3,spent:45,last_at:new Date(Date.now()-2*86400000).toISOString(),top:['Gyozas','Ramen']} : null; },
    pos_open_delivery:function(a){ auth(a); var yum=a.p_channel==='yummy'; if(!yum&&String(a.p_name||'').trim().length<2) throw {message:'Escribe el nombre del cliente'};
      if(yum){ S.yummyN=(S.yummyN||0)+1; window.__yummyArgs=a; }
      var o={id:++id,kind:'delivery',table_id:null,label:yum?String(S.yummyN):a.p_name,phone:yum?'':a.p_phone,address:yum?'':a.p_address,delivery_fee:yum?0:a.p_fee,channel:yum?'yummy':'propio',status:'abierta',service_pct:0,opened_at:new Date().toISOString()}; S.orders.push(o); return o.id; },
    pos_set_delivery:function(a){ auth(a); var o=S.orders.find(function(x){return x.id===a.p_order}); o.label=a.p_name; o.phone=a.p_phone; o.address=a.p_address; o.delivery_fee=a.p_fee; if(a.p_channel) o.channel=a.p_channel; },
    pos_set_available:function(a){ auth(a); menu.dishes.find(function(d){return d.id===a.p_dish}).available=a.p_available; },
    // Sabores agotados (como pos.sql): solo los que el plato tiene, en su orden; todos = NINGUNO (el plato entero agotado)
    pos_set_options_out:function(a){ auth(a); var d=menu.dishes.find(function(x){return x.id===a.p_dish}); if(!(d.options||[]).length) throw {message:d.name+' no tiene sabores para elegir'};
      var fuera=d.options.filter(function(o){return (a.p_out||[]).indexOf(o)>=0}), ninguno=fuera.length>=d.options.length; d.available=!ninguno; d.options_out=ninguno?[]:fuera;
      (S.sabores=S.sabores||[]).push({dish:d.id,out:(a.p_out||[]).slice()}); return {available:!ninguno,options_out:d.options_out}; },
    pos_inventory:function(){ return [{id:1,name:'Fideos',unit:'kg',stock:10,min:3},{id:2,name:'Cerdo',unit:'kg',stock:1,min:2}]; },
    pos_count:function(a){ auth(a); window.__count=a.p_counts; return a.p_counts.length; },
    // Conteo guiado (Inventario parte 2, 14/12): un conteo abierto por zona; la ronda va por lugar y nombre, a ciegas (sin el stock)
    pos_conteo_inicio:function(a){ auth(a); var C=cnt();
      return {ventas_hoy:!!S.ventasHoy, zonas:['cocina','afuera'].map(function(z){ var its=cntIns(z), ab=cntAb(z);
        return {zona:z,total:its.length,activos:its.filter(function(i){return i.activo}).length,ultimo:C.ultimo[z]||null,
          abierto:ab?{id:ab.id,empezado_at:ab.at,por:'Cajera',anotados:Object.keys(ab.lineas).length}:null}; })}; },
    pos_conteo_abrir:function(a){ var e=auth(a), C=cnt(); if(['cocina','afuera'].indexOf(a.p_zona)<0) throw {message:'Zona no válida: elige Cocina o Afuera'};
      var ab=cntAb(a.p_zona); if(!ab){ ab={id:++C.n,zona:a.p_zona,estado:'abierto',at:new Date().toISOString(),por:e.id,lineas:{}}; C.lista.push(ab); }
      return {id:ab.id,zona:ab.zona,ventas_hoy:!!S.ventasHoy,items:cntItems(ab)}; },
    pos_conteo_anotar:function(a){ var e=auth(a), c=cnt().lista.find(function(x){return x.id===a.p_conteo}), i=S.insumos.find(function(x){return x.id===a.p_ing});
      if(!c) throw {message:'Ese conteo no existe'}; if(c.estado!=='abierto') throw {message:'Ese conteo ya se '+(c.estado==='guardado'?'guardó':'descartó')+': empieza uno nuevo'};
      if(!i||i.zona!==c.zona) throw {message:'Ese insumo no es de este conteo'};
      if(a.p_lugar){ if(['nevera','congelador','despensa','barra','otro'].indexOf(a.p_lugar)<0) throw {message:'Lugar no válido: '+a.p_lugar}; i.lugar=a.p_lugar; }
      var tot=null;
      if(a.p_estado==='contado'){ if(a.p_cerrados==null&&a.p_suelto==null) throw {message:'Escribe cuánto hay (o toca «No hay»)'};
        if((a.p_cerrados||0)<0||(a.p_suelto||0)<0) throw {message:'Cantidad no válida'};
        if(a.p_cerrados!=null&&a.p_cerrados!==Math.trunc(a.p_cerrados)) throw {message:'Los paquetes cerrados van enteros (lo abierto va en «Abierto o suelto»)'};
        tot=Math.round(((a.p_cerrados||0)*i.paquete+(a.p_suelto||0))*1000)/1000;
        c.lineas[i.id]={estado:'contado',cerrados:a.p_cerrados,suelto:a.p_suelto,total:tot,emp:e.id};
      } else if(a.p_estado==='no_encontrado'){ c.lineas[i.id]={estado:'no_encontrado',cerrados:null,suelto:null,total:null,emp:e.id}; }
      else throw {message:'Estado no válido: '+a.p_estado};
      window.__anotados=(window.__anotados||[]).concat([{ing:i.id,estado:a.p_estado,cerrados:a.p_cerrados,suelto:a.p_suelto,lugar:a.p_lugar||null,total:tot}]);
      return {id:i.id,estado:a.p_estado,total:tot,unidad:i.unidad,anotados:Object.keys(c.lineas).length}; },
    pos_conteo_resumen:function(a){ auth(a); var c=cnt().lista.find(function(x){return x.id===a.p_conteo}); if(!c) throw {message:'Ese conteo no existe'}; return cntRes(c); },
    pos_conteo_guardar:function(a){ var e=auth(a), C=cnt(), c=C.lista.find(function(x){return x.id===a.p_conteo});
      if(!c) throw {message:'Ese conteo no existe'}; if(c.estado!=='abierto') throw {message:'Ese conteo ya se '+(c.estado==='guardado'?'guardó':'descartó')};
      var res=cntRes(c), n=0; if(!res.contados) throw {message:'Todavía no contaste ningún insumo'};
      Object.keys(c.lineas).forEach(function(k){ var l=c.lineas[k], i=S.insumos.find(function(x){return String(x.id)===k}); if(l.estado==='contado'){ i.stock=l.total; i.activo=true; n++; } });
      c.estado='guardado'; C.ultimo[c.zona]=new Date().toISOString(); window.__conteoGuardado={id:c.id,por:e.id,n:n};
      return Object.assign(res,{guardados:n,estado:'guardado'}); },
    pos_conteo_descartar:function(a){ auth(a); var c=cnt().lista.find(function(x){return x.id===a.p_conteo}); if(!c||c.estado!=='abierto') throw {message:'Ese conteo ya no está abierto'}; c.estado='descartado'; },
    pos_move:function(a){ auth(a); var o=S.orders.find(function(x){return x.id===a.p_order}); o.table_id=a.p_table; },
    // Feria (Edgar, 14/12): el número del 1 al 30 para ubicar al cliente; no se repite entre pedidos abiertos
    pos_feria_num:function(a){ auth(a); var o=S.orders.find(function(x){return x.id===a.p_order}), t=o&&tables.find(function(x){return x.id===o.table_id}), n=a.p_num;
      if(n!=null&&(n<1||n>30)) throw {message:'El número va del 1 al 30'};
      if(!o||o.status!=='abierta') throw {message:'Ese pedido ya no está abierto'};
      if(!t||t.area!=='Feria') throw {message:'El número es para los pedidos de la Feria'};
      var otro=n!=null&&S.orders.find(function(x){return x.status==='abierta'&&x.feria_num===n&&x.id!==o.id});
      if(otro) throw {message:'El número '+n+' ya lo tiene '+lbl(otro)+', que sigue abierta: elige otro'};
      o.feria_num=n; window.__feriaNums=(window.__feriaNums||[]).concat([[o.id,n]]); },
    pos_sin_datos:function(a){ auth(a); var o=S.orders.find(function(x){return x.id===a.p_order}); if(!o||o.status!=='abierta') throw {message:'Ese pedido ya no está abierto o ya tiene cliente'};
      if(String(a.p_motivo||'').trim().length<3) throw {message:'Escribe por qué no da sus datos'}; o.sin_datos=String(a.p_motivo).trim(); },
    pos_cancel:function(a){ auth(a); var o=S.orders.find(function(x){return x.id===a.p_order}); o.status='anulada'; },
    pos_pay:function(a){ auth(a); if(!S.session) throw {message:'La caja está cerrada'};
      if(a.p_op&&(S.ops=S.ops||{})[a.p_op]) return Object.assign({},S.ops[a.p_op],{repetido:true});
      porSubir(a.p_order,'cobrar');
      var o0=S.orders.find(function(x){return x.id===a.p_order}), due0=Math.round((tot(o0).total-(o0.paid||0))*100)/100;
      if(a.p_total!=null&&Math.abs(due0-a.p_total)>0.009) throw {message:'La cuenta cambió: revísala (ahora falta Ref '+due0.toFixed(2).replace('.',',')+')'};
      if(a.p_rate!=null&&a.p_rate!==S.rate&&a.p_payments.some(function(p){return ['efectivo_bs','pago_movil','punto_juridico','punto_natural','punto_debito','punto_credito'].indexOf(p.method)>=0;})) throw {message:'La cuenta cambió: revísala (la tasa ahora es '+S.rate+' Bs por €)'};
      var cy=a.p_payments.reduce(function(s2,p){return s2+(!p.tip&&(p.method==='cuenta'||p.method==='yummy')?p.amount:0);},0);
      if(cy>due0+0.009) throw {message:'«A cuenta» y Yummy no pueden pasar de lo que falta por cobrar'};
      if(a.p_sin_datos){ if(String(a.p_sin_datos).trim().length<3) throw {message:'Escribe el motivo por el que el cliente no da sus datos'}; o0.sin_datos=a.p_sin_datos; }
      window.__payArgs=(window.__payArgs||[]).concat([a]);
      var r0=R.pos_pay_(a); if(a.p_op) S.ops[a.p_op]=r0; return r0; },
    pos_pay_:function(a){ var o=S.orders.find(function(x){return x.id===a.p_order}); var t=tot(o).total, paid=0;
      if(a.p_sello!==undefined&&a.p_sello!==null) o.sello=a.p_sello; window.__sello=a.p_sello;
      a.p_payments.forEach(function(p){ var r=['efectivo_usd','zelle','binance','paypal','cuenta','yummy'].indexOf(p.method)>=0?p.amount:p.amount/S.rate; if(!p.tip) paid+=Math.round(r*100)/100; S.payments.push(Object.assign({order_id:o.id,amount_ref:Math.round(r*100)/100},p)); if(p.device!=='Caja') S.alerts.push({order_id:o.id,label:'Feria 3',by:'Cajera',device:p.device,amount_ref:Math.round(r*100)/100,at:new Date().toISOString()}); });
      // Cuenta dividida (auditoría del 3/12, D1): lo de una persona se compara con lo que le falta a ella; lo que sobra es su vuelto
      var who=(a.p_payments.find(function(p){return p.person;})||{}).person;
      if(who&&o.split&&o.split.n>=2){ var row=splitTot(o).find(function(r){return r.person===who;}), pov=row?Math.round((row.paid-row.total)*100)/100:0, ch1=null;
        if(pov>0.02){ ch1={currency:'REF',amount:pov}; paid=Math.round((paid-pov)*100)/100; S.payments.push({order_id:o.id,method:'efectivo_usd',amount:-pov,amount_ref:-pov,person:who,reference:'vuelto'}); }
        var due1=t-(o.paid||0); if(paid<due1-0.02){ o.paid=(o.paid||0)+paid; window.__lastPay={total:t,paid:paid,payments:a.p_payments,change:a.p_change_currency}; return {total:t,paid:paid,rest:Math.round((due1-paid)*100)/100,closed:false,change:ch1}; }
        if(ch1){ o.paid=(o.paid||0)+paid; o.status='cobrada'; window.__lastPay={total:t,paid:paid,payments:a.p_payments,change:a.p_change_currency}; return {total:due1,paid:paid,closed:true,change:ch1}; } }
      var due=t-(o.paid||0); if(paid<due-0.02){ if(!a.p_partial) throw {message:'Falta por cobrar'}; o.paid=(o.paid||0)+paid; return {total:t,paid:paid,rest:due-paid,closed:false}; } o.paid=(o.paid||0)+paid; o.status='cobrada'; t=due; var over=Math.round((paid-t)*100)/100; window.__lastPay={total:t,paid:paid,payments:a.p_payments,change:a.p_change_currency};
      return {total:t,paid:paid,closed:true,change:over>0.02?(a.p_change_currency==='MIX'&&Math.floor(over)>=1&&over-Math.floor(over)>0.009?{currency:'MIX',amount:over,usd:Math.floor(over),bs:Math.round((over-Math.floor(over))*S.rate*100)/100}:{currency:a.p_change_currency==='MIX'?'BS':a.p_change_currency,amount:(a.p_change_currency!=='REF'&&a.p_change_currency!=='PROPINA')?Math.round(over*S.rate*100)/100:over}):null}; },
    pos_cash_summary:function(){ if(!S.session) return null; var m={}; S.payments.forEach(function(p){ m[p.method]=m[p.method]||{amount:0,currency:'x',amount_ref:0}; m[p.method].amount+=p.amount; }); m.pago_movil={amount:253550.56}; m.punto_juridico={amount:419655.43};
      var r={payments:[{method:'pago_movil',amount:253550.56,ref:'1234',at:new Date().toISOString(),label:'Tokio 3',by:'Ana'},{method:'punto_juridico',amount:419655.43,ref:'',at:new Date().toISOString(),label:'Edo 1',by:'Cajera'}],outs:(S.outs||[]).slice(),vieja:!!S.session.vieja,sin_datos:S.orders.filter(function(o){return o.status==='cobrada'&&o.sin_datos;}).length,id:S.session.id,status:'abierta',opened_at:S.session.opened_at,opened_by:S.session.opened_by||'Cajera',opening_usd:20,opening_bs:0,methods:m,premios:S.premios||[],orders:S.orders.filter(function(o){return o.status==='cobrada'}).length,sales:10,service:1,discounts:[],voids:S.items.filter(function(i){return i.status==='anulado'}).map(function(i){return {order:'x',item:i.name,qty:i.qty,amount:i.qty*i.unit_price,reason:i.void_reason,by:'Cajera'}}),open_orders:S.orders.filter(function(o){return o.status==='abierta'&&(S.items.some(function(i){return i.order_id===o.id})||o.paid>0)}).length,blind_at:S.session.blind?S.session.blind.at:null};
      // Cierre ciego (29/11): como la base, sin el primer conteo guardado no llegan el efectivo, sus pagos ni las ventas
      if(!S.session.blind){ delete m.efectivo_usd; delete m.efectivo_bs; r.payments=r.payments.filter(function(p){return p.method!=='efectivo_usd'&&p.method!=='efectivo_bs'}); r.sales=null; r.service=null; r.ciego=true; }
      return r; },
    // Libro de la tablet: lo que le dejó a la laptop sin internet (29/11)
    pos_offline_report:function(a){ window.__libro=(window.__libro||[]).concat(a.p_items||[]); window.__libroDev=a.p_device; return (a.p_items||[]).length; },
    pos_cash_blind:function(a){ var e=auth(a); if(!e.cc) throw {message:'No tienes permiso para cobrar'}; if(!S.session) throw {message:'La caja no está abierta'};
      var ab=R.pos_cash_summary().open_orders; if(ab) throw {message:'Hay '+ab+' pedido'+(ab===1?'':'s')+' abierto'+(ab===1?'':'s')+': cóbralo o anúlalo antes de revisar el cierre'};
      window.__blindArgs=a; if(!S.session.blind) S.session.blind={count:a.p_counted,at:new Date().toISOString()}; return R.pos_cash_summary(); },
    pos_canje:function(a){ var e=auth(a); if(!e.cc) throw {message:'No tienes permiso para cobrar'}; var tipo=null,n=0,valor=0;
      function tipoDe(i){ var d=menu.dishes.find(function(x){return x.id===i.dish_id}), c=d&&menu.categories.find(function(x){return x.id===d.category_id}), cat=c?c.name.toLowerCase():'';
        return cat==='bebidas'?'bebida':cat==='ramen'&&i.variant==='Peq'?'ramen':i.name.toLowerCase()==='taiyaki'?'taiyaki':null; }
      a.p_items.forEach(function(x){ var i=S.items.find(function(y){return y.id===x.id&&y.order_id===a.p_order}); var k=tipoDe(i); if(!k) throw {message:'«'+i.name+'» no entra en el canje'}; if(tipo&&tipo!==k) throw {message:'El canje es de un solo tipo'}; tipo=k; n+=x.qty; });
      if((tipo==='taiyaki'&&n!==6)||(tipo!=='taiyaki'&&n!==2)) throw {message:'El premio no está completo'};
      a.p_items.forEach(function(x){ var i=S.items.find(function(y){return y.id===x.id}); valor+=x.qty*i.unit_price;
        if(x.qty<i.qty){ i.qty-=x.qty; S.items.push(Object.assign({},i,{id:++id,qty:x.qty,unit_price:0,promo:'Canje tarjeta de puntos',canje:{precio:i.unit_price,de:i.id}})); }
        else { i.canje={precio:i.unit_price}; i.unit_price=0; i.promo='Canje tarjeta de puntos'; } });
      window.__canje={premio:tipo,unidades:n,valor:valor}; return window.__canje; },
    pos_canje_quitar:function(a){ auth(a); var n=0; S.items.filter(function(i){return i.order_id===a.p_order&&i.canje;}).forEach(function(i){ var de=i.canje.de&&S.items.find(function(y){return y.id===i.canje.de});
        if(de){ de.qty+=i.qty; S.items.splice(S.items.indexOf(i),1); } else { i.unit_price=i.canje.precio; i.promo=''; i.canje=null; } n++; }); if(!n) throw {message:'Esta cuenta no tiene canje'}; return n; },
    pos_cash_open:function(a){ auth(a); S.sid=(S.sid||0)+1; S.session={id:S.sid,opened_at:new Date().toISOString(),opened_by:'Cajera'}; return S.sid; },
    pos_cash_close:function(a){ auth(a); window.__closeArgs=a; window.__closed=a.p_counted; S.session=null; S.outs=[]; return {}; },
    pos_set_rate:function(a){ auth(a); if(S.bcv&&Math.abs(a.p_rate-S.bcv)>S.bcv*0.2) throw {message:'La tasa '+a.p_rate+' Bs por € se aleja más de 20 % de la última del BCV ('+S.bcv+')'}; S.rate=a.p_rate; window.__rateArgs=a; },
    pos_top_dishes:function(){ return menu.dishes.filter(function(d){return d.name==='Gyozas'||d.name==='Imo mochi';}).map(function(d){return d.id;}); },
    pos_lan_token:function(){ return {token:'llave-de-prueba', ips:['192.168.0.122'], port:8080}; }
  };
  // ---- Juegos (una sola moneda: puntos) -----------------------------------------------------------------------------
  // Tragamonedas, ruleta y blackjack del personal (pos-juegos.js). El estado vive en S.jgo y empieza con 3 puntos: cada
  // jugada cuesta 1 y el premio vuelve al mismo saldo, sin tope por día (Edgar, 3/12 y 6/12).
  // Una prueba fuerza lo que sale con window.__JGO: {carretes:['ramen','ramen','sushi']}, {casilla:10} o
  // {mazo:['5♠','10♣','6♥','7♦','9♣']} (se reparte jugador, crupier, jugador, crupier y luego en orden); sin eso, al azar.
  // Premios como los del servidor: tragamonedas 3 iguales = 3 y 2 iguales = 1; ruleta: rueda de 15 casillas (x3 en la 0,
  // x1 en la 5, x2 en la 10 y Shibu en las demás); blackjack ganar = 1, blackjack = 2 y empate devuelve el punto.
  // Cada respuesta trae puntos_jugando: lo que le quedó al pagar la jugada (lo que la tablet muestra mientras gira).
  S.jgo={puntos:3,jugadas:0,activo:true,manos:{}};
  (function(){
    var SIM=['shibu','ramen','sushi','taiyaki','dango','estrella'], CASILLAS=[3,0,0,0,0,1,0,0,0,0,2,0,0,0,0];
    var RANGOS=['A','2','3','4','5','6','7','8','9','10','J','Q','K'], PALOS=['♠','♥','♦','♣'];
    function forzado(k){ return window.__JGO&&window.__JGO[k]!=null?window.__JGO[k]:null; }
    function cuenta(o){ var J=S.jgo; return Object.assign(o,{puntos:J.puntos,jugadas:J.jugadas}); }
    function cobra(a){ var J=S.jgo; auth(a); (window.__jgoLlamadas=window.__jgoLlamadas||[]).push(a);
      if(!J.activo) throw {message:'Los juegos están apagados por hoy'};
      if(J.puntos<1) throw {message:'No tienes tokens para jugar: cada jugada cuesta 1 token y las misiones te dan más'};
      J.puntos--; J.jugadas++; return J.puntos; }
    function paga(n){ S.jgo.puntos+=n; return n; }
    function pts(n){ return n+(n===1?' punto':' puntos'); }
    // Los mensajes, iguales a los de misiones.sql
    function valor(c){ var r=c.slice(0,-1); return r==='A'?11:(r==='J'||r==='Q'||r==='K')?10:+r; }
    function total(m){ var t=0,ases=0; m.forEach(function(c){ var v=valor(c); t+=v; if(v===11) ases++; }); while(t>21&&ases){ t-=10; ases--; } return t; }
    function baraja(){ var d=[]; PALOS.forEach(function(p){ RANGOS.forEach(function(r){ d.push(r+p); }); });
      for(var i=d.length-1;i>0;i--){ var k=Math.floor(Math.random()*(i+1)), x=d[i]; d[i]=d[k]; d[k]=x; } return d; }
    function saca(m){ if(!m.mazo.length) m.mazo=baraja(); return m.mazo.shift(); }
    function termina(m,estado){ var p=0; m.estado=estado;
      if(estado==='blackjack') p=paga(2); else if(estado==='gano') p=paga(1); else if(estado==='empate') S.jgo.puntos++;
      m.premio=p; m.mensaje=estado==='blackjack'?'¡Blackjack! +'+pts(p):estado==='gano'?'¡Le ganaste al crupier! +'+pts(p):
        estado==='empate'?'Empate: vuelve tu punto':'Ganó la casa: sin premio esta vez'; }
    function crupierJuega(m){ var tj=total(m.j); while(total(m.c)<17) m.c.push(saca(m)); var tc=total(m.c); termina(m,tc>21||tj>tc?'gano':tj===tc?'empate':'perdio'); }
    function mano(m,quedan){ var fin=m.estado!=='jugando', o={id:m.id,jugador:m.j.slice(),crupier:fin?m.c.slice():[m.c[0],null],total:total(m.j),estado:m.estado,premio:m.premio||0,
      mensaje:m.mensaje||'¿Pides otra carta o te plantas?',puntos_jugando:quedan}; if(fin) o.total_crupier=total(m.c); return cuenta(o); }
    Object.assign(R,{
      jgo_estado:function(a){ auth(a); return cuenta({activo:S.jgo.activo,mensaje:'',casillas:CASILLAS.slice()}); },
      jgo_tragamonedas:function(a){ var quedan=cobra(a), c=forzado('carretes')||[0,1,2].map(function(){ return SIM[Math.floor(Math.random()*SIM.length)]; });
        var iguales=c[0]===c[1]&&c[1]===c[2]?3:c[0]===c[1]||c[1]===c[2]||c[0]===c[2]?2:0, p=paga(iguales===3?3:iguales===2?1:0);
        return cuenta({carretes:c.slice(),premio:p,puntos_jugando:quedan,mensaje:!p?'Sin premio esta vez':
          (iguales===3?(c[0]==='shibu'?'¡Tres Shibu!':'¡Tres iguales!'):'¡Dos iguales!')+' +'+pts(p)}); },
      jgo_ruleta:function(a){ var quedan=cobra(a), k=forzado('casilla'); k=k==null?Math.floor(Math.random()*CASILLAS.length):+k; var base=CASILLAS[k], p=paga(base);
        return cuenta({casilla:k,mult:base,premio:p,puntos_jugando:quedan,mensaje:!p?'Salió Shibu: sin premio esta vez':'¡x'+base+'! +'+pts(p)}); },
      jgo_bj_empezar:function(a){ var quedan=cobra(a), f=forzado('mazo'), m={id:++id,emp:a.p_emp,mazo:f?f.slice():baraja(),j:[],c:[],estado:'jugando'};
        m.j.push(saca(m)); m.c.push(saca(m)); m.j.push(saca(m)); m.c.push(saca(m)); S.jgo.manos[m.id]=m;
        var nj=total(m.j)===21, nc=total(m.c)===21; if(nj||nc) termina(m,nj&&nc?'empate':nj?'blackjack':'perdio'); return mano(m,quedan); },
      jgo_bj_accion:function(a){ auth(a); var m=S.jgo.manos[a.p_id], antes=S.jgo.puntos; if(!m||m.emp!==a.p_emp) throw {message:'Esa mano ya no está: reparte otra'};
        if(m.estado!=='jugando') throw {message:'Esa mano ya terminó'};
        if(a.p_accion==='pedir'){ m.j.push(saca(m)); var t=total(m.j); if(t>21) termina(m,'perdio'); else if(t===21) crupierJuega(m); }
        else if(a.p_accion==='plantarse') crupierJuega(m); else throw {message:'Esa jugada no existe'};
        return mano(m,antes); }
    });
  })();
  // ---- fin de Juegos (una sola moneda) ------------------------------------------------------------------------------
  window.__R=R;   // las pruebas pueden añadir funciones (p. ej. las de WhatsApp)
  window.__soltar=function(){ (window.__colgados||[]).splice(0).forEach(function(f){ f(); }); };
  function Q(t){ this.t=t; } Q.prototype.select=function(){return this}; Q.prototype.order=function(){return this};
  Q.prototype.then=function(res,rej){ if(window.__OFFLINE) return Promise.resolve({data:null,error:{message:'TypeError: Failed to fetch'}}).then(res,rej); if(window.__LENTO) return Promise.resolve({data:null,error:{message:'TimeoutError: Tiempo de espera agotado'}}).then(res,rej); var d=this.t==='categories'?menu.categories:menu.dishes; return Promise.resolve({data:JSON.parse(JSON.stringify(d)),error:null}).then(res,rej); };
  window.supabase={createClient:function(){ var cbs=[],session=null; return {
    from:function(t){return new Q(t)},
    storage:{ from:function(b){ return { upload:function(path,blob,o){ if(window.__OFFLINE||window.__UPLOAD_FAIL) return Promise.resolve({data:null,error:{message:'Failed to fetch'}});
      (S.uploads=S.uploads||[]).push({bucket:b,path:path,type:o&&o.contentType,size:blob&&blob.size}); return Promise.resolve({data:{path:path},error:null}); } }; } },
    functions:{ invoke:function(n,o){ (window.__invokes=window.__invokes||[]).push({fn:n,body:o&&o.body}); return Promise.resolve({data:{sent:0,failed:0},error:null}); } },
    rpc:function(n,a){
      // __MEDIO: el servidor responde pero no trabaja (500 con statement timeout, como el 13/12 y el 16/12). __DEMORA: cada respuesta
      // tarda esos ms; lo que se pregunta solo (estado, cuenta…) se corta a los 12 s como en fetchConTope (pos-base.js)
      var res=function(){ if(window.__OFFLINE) return {data:null,error:{message:'TypeError: Failed to fetch'},status:0}; if(window.__LENTO) return {data:null,error:{message:'TimeoutError: Tiempo de espera agotado'},status:0};
        if(window.__MEDIO) return {data:null,error:{code:'57014',message:'canceling statement due to statement timeout',details:null,hint:null},status:500};
        try{ return {data:R[n](a||{}),error:null,status:200}; }catch(e){ return {data:null,error:e,status:400}; } };
      // __COLGAR: esas funciones no responden hasta que la prueba llame window.__soltar() (y entonces se hacen, tarde).
      // __PERDER: se hacen, pero la respuesta se pierde (524 de Cloudflare)
      if((window.__COLGAR||[]).indexOf(n)>=0) return new Promise(function(ok){ (window.__colgados=window.__colgados||[]).push(function(){ ok(res()); }); });
      if((window.__PERDER||[]).indexOf(n)>=0) return Promise.resolve().then(function(){ res(); return {data:null,error:{message:'<!DOCTYPE html><html><head><title>supabase.co | 524: A timeout occurred</title></head><body>Error code 524</body></html>'},status:524}; });
      var ms=Number(window.__DEMORA)||0; if(!ms) return Promise.resolve().then(res);
      var corta=/^(pos_state|pos_order|wa_pending|mis_estado|pos_meta|pos_carnets|pos_notas|pos_top_dishes|menu_promos|pos_announcements)$/.test(n)&&ms>12000;
      return new Promise(function(ok){ setTimeout(function(){ ok(corta?{data:null,error:{message:'TimeoutError: Tiempo de espera agotado'},status:0}:res()); },corta?12000:ms); }); },
    auth:{ onAuthStateChange:function(cb){cbs.push(cb); window.__authEmit=function(ev){ cbs.forEach(function(c){c(ev,session)}); }; setTimeout(function(){cb('INITIAL',session)})},
      signInWithPassword:function(){ session={user:{}}; cbs.forEach(function(cb){cb('SIGNED_IN',session)}); return Promise.resolve({error:null}); },
      getSession:function(){ return Promise.resolve({ data:{ session: session ? { access_token:'token-prueba' } : null }, error:null }); },
      signOut:function(o){ window.__salir=(o&&o.scope)||'global'; session=null; cbs.forEach(function(cb){cb('SIGNED_OUT',null)}); } } }; }};
})();
