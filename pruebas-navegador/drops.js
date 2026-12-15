// Drops de las mesas (Edgar, 9/12; fase 1) en la tablet, con el Supabase falso y las funciones falsas de recorrido-shibu.js
// más las de drops de aquí:
//  d1 Mi perfil trae «Mochila» y «Libro» (antes de la Expendedora); la mochila clara y compacta (Edgar, 9/12): «18 de 20
//     espacios», cada pila de cartas iguales en un espacio (×4), los libres, los cerrados del nivel (+2 con el nivel 2) y,
//     desde la Parte 5, sin espacios a la venta (la Mochila más grande y el espacio del bolso se compran en la expendedora),
//     el bolso con sus 2 potenciadores y los filtros; el neón, el dorado y el especial se ven en su espacio pero lo que
//     hacen se lee solo al tocarlos
//  d2 tocar un espacio muestra al lado la carta, lo que es y sus botones; vender llama a drp_vender y la pila baja
//  d3 abrir un pack (Parte 5): primero el pack solo; se toca, tiembla y salen las cartas tapadas; se dan vuelta solas y la
//     última (la más rara) espera brillando a que la toquen
//  d4 el libro (un recetario en pixel art): abre en el índice; las páginas que tiene (con lo que falta, el neón que tapa) y
//     las que no («???»); las esquinas pasan la hoja y la cinta vuelve al índice; cocinar: «¡Aprendiste el Matcha latte!»
//  d4c con los platos del menú (Parte 6) el libro tiene 47 recetas: el índice en 3 hojas, las recetas desde la página 7 y
//     el buscador va a la hoja de lo que encontró
//  d5 la expendedora de 5 filas (A comida, B potenciadores, C ingredientes, D packs, E mejoras) con 3 cada una; en la fila
//     de comida, el plato con receta en el libro sale con su dibujo en pixel art (Parte 6); comprar un
//     pack (se mantiene el botón) llama a drp_comprar; en la fila de las mejoras la Mochila más grande se compra
//     (drp_ampliar); abajo la bandeja: vender con el botón o arrastrando la carta a la máquina
//  d5b «Cambiar» (Parte 5; Edgar, 13/12: 5 tokens, sin límite): el botón en el letrero con el precio que manda la base, pide
//     confirmación, llama a drp_cambiar_maquina, cobra y la máquina muestra lo nuevo; sin tokens, Shibu avisa y no pregunta
//  d6b si la mochila está llena, el aviso dice qué se perdió
//  d6 el aviso del drop al cobrar: arriba, dice la mesa, no tapa ningún toque, se va solo en unos 3 segundos y se marca avisado;
//     el legendario sale morado
//  d7 con una mesa propia abierta (Edgar, 13/12): la mochila se ve y se usa igual y las fichas se juegan; solo los
//     potenciadores puestos no se ponen ni se sacan («Guardar en la mochila» apagado, con su explicación)
//  d8 la lista de la mesa desde el ticket («🎁 Drops»)
//  y sin errores de JavaScript. Saca las capturas para la aprobación (CAPTURAS=carpeta).
// Uso: node pruebas-navegador/drops.js (puerto 8964; RAIZ=otra/carpeta prueba otra copia)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const ROOT = process.env.RAIZ ? path.resolve(process.env.RAIZ) : path.join(__dirname, "..");
const CAPT = process.env.CAPTURAS ? path.resolve(process.env.CAPTURAS) : null;
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
            ".webp": "image/webp", ".woff2": "font/woff2", ".jpg": "image/jpeg" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const FALSO_MIS = (fs.readFileSync(path.join(ROOT, "pruebas-navegador/recorrido-shibu.js"), "utf8").match(/const FALSO_MIS=`([\s\S]*?)`;\n/) || [])[1];
if (!FALSO_MIS) { console.log("FALLÓ: no encontré las funciones falsas de recorrido-shibu.js"); process.exit(1); }
const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
// Las funciones falsas de drops (como drops.sql, con datos fijos)
const EXTRA = `(function () { var R = window.__R, S = window.__S, M = window.__MIS, misEstado = R.mis_estado;
  M.puntos[1] = 34; M.tienda = M.tienda.slice(0, 3);
  var I = {
    fideos: ['ingrediente', 'Fideos', 'comun', 'tokio', 1], cebollin: ['ingrediente', 'Cebollín', 'comun', 'tokio', 1], huevo: ['ingrediente', 'Huevo', 'comun', 'tokio', 1],
    maiz: ['ingrediente', 'Maíz', 'comun', 'tokio', 1], caldo: ['ingrediente', 'Caldo', 'poco', 'tokio', 3], cerdo: ['ingrediente', 'Cerdo', 'poco', 'tokio', 3],
    chashu: ['ingrediente', 'Chashu flameado', 'raro', 'tokio', 15, 'cerdo', 'cerdo'], 'caldo-eterno': ['ingrediente', 'Caldo eterno', 'leg', 'tokio', 45, 'caldo', 'caldo'],
    te: ['ingrediente', 'Té', 'comun', 'feria', 1], fruta: ['ingrediente', 'Fruta', 'comun', 'feria', 1], azucar: ['ingrediente', 'Azúcar', 'comun', 'feria', 1],
    'masa-taiyaki': ['ingrediente', 'Masa de taiyaki', 'poco', 'feria', 3, null, 'taiyaki'], empanizado: ['ingrediente', 'Empanizado', 'comun', 'edo', 1],
    camaron: ['ingrediente', 'Camarón', 'poco', 'edo', 3], 'receta-gyozas': ['receta', 'Receta: Gyozas', 'poco', null, 6, null, 'pagina', 'gyozas'],
    'receta-matcha-latte': ['receta', 'Receta: Matcha latte', 'poco', null, 3, null, 'pagina', 'matcha-latte'],
    'plato-ramen-shoyu': ['plato', 'Ramen shoyu', 'comun', null, 78, null, 'plato', 'ramen-shoyu'],
    leche: ['ingrediente', 'Leche', 'comun', 'feria', 1], naruto: ['ingrediente', 'Naruto', 'poco', 'tokio', 3],
    'pack-tokio': ['pack', 'Tokio pack', 'poco', 'tokio', 0, null, 'pack-tokio'], 'pack-chef': ['pack', 'Chef pack', 'poco', null, 0, null, 'pack-chef']
  };
  var INS = { te: 'Té verde', fruta: 'Mora, parchita, limón, flor de jamaica, plátano', azucar: 'Azúcar', fideos: 'Fideos de ramen', caldo: 'Caldo de cerdo, caldo de pollo' };
  var D = window.__DRP = { seq: 7000, mesas: 0, vendidas: [], compras: [], visto: [], avisado: [], abiertos: [], cocinadas: [], marcadas: [], mover: [], listas: [],
    semana: 6, total: 6, libro: ['matcha-latte', 'ramen-shoyu', 'okonomiyaki'], nuevos: [], legendarios: [], cartas: [], mejoras: 2, bolsoEsp: 2, ampliar: [],
    // «Cambiar» la máquina (Parte 5): las vueltas, lo que cuesta y las llamadas
    vuelta: 0, cambioPrecio: 5, cambios: [],
    // Las mesas cobradas que no soltaron nada (Edgar, 10/12) y las que la tablet ya avisó
    sinBotin: [], botinVisto: [],
    // Se quema al cocinar (60 %, −10 el Gato que tiene en el bolso) y la Sartén de chef, que hoy sale en la máquina (Edgar, 9/12)
    cocina: { quema: 50, base: 60, piso: 10, mejora: 10, suerte: 10, nivel: 0, max: 3, gato: true, olfato: false, precio: 25, sale: true, hoy: false, cada_dias: 3 },
    // Los objetos que se desbloquean cocinando recetas nuevas: la próxima desbloquea 2
    objetos: { activo: true, libres: 12, total: 29, proximos: [{ id: 4, nombre: 'Delantal estrella', icono: '⭐' }] },
    quemar: false, quemadas: [],
    // Parte 7 (Edgar, 13/12): el nivel de cada receta del libro (1 si no está aquí) y la lista de la mesa con niveles
    niveles: {}, listaNivel: false };
  D.dar = function (n) { M.puntos[1] += n; };
  function precioMochila() { return D.mejoras < 3 ? [15, 30, 50][D.mejoras] : null; }   // (Edgar 10/12: a la mitad)
  function precioBolso() { return D.bolsoEsp < 3 ? [20, 40][D.bolsoEsp - 1] : null; }
  function carta(item, acabado, extra) {
    var x = I[item];
    var c = { id: ++D.seq, item: item, tipo: x[0], nombre: x[1], rareza: x[2], zona: x[3], tercios: x[4], base: x[5] || null, icono: x[6] || item, receta: x[7] || null,
              acabado: acabado || '', origen: 'mesa', visto: true, at: new Date().toISOString(), en_libro: x[0] === 'receta' ? D.libro.indexOf(x[7]) >= 0 : null,
              nivel: x[0] === 'receta' && D.libro.indexOf(x[7]) >= 0 ? (D.niveles[x[7]] || 1) : null };
    return Object.assign(c, extra || {});
  }
  [['fideos'], ['fideos'], ['fideos'], ['fideos'], ['caldo', 'neon'], ['huevo'], ['huevo'], ['cebollin'], ['cebollin'], ['cebollin'], ['cerdo'], ['te', 'dorado'],
   ['azucar'], ['azucar'], ['leche'], ['masa-taiyaki', 'especial'], ['chashu'], ['maiz'], ['caldo-eterno'], ['naruto'], ['receta-gyozas'], ['receta-matcha-latte'], ['pack-tokio'], ['pack-chef']]
    .forEach(function (x, i) { D.cartas.push(carta(x[0], x[1], i >= 16 && i <= 18 ? { visto: false } : null)); });
  D.cartas.push(carta('plato-ramen-shoyu', '', { rareza: 'leg', datos: { rareza: 'leg' } }));
  function quien(a) { var e = S.staff.find(function (x) { return x.id === a.p_emp; }); if (!e || e.pin !== a.p_pin) throw { message: 'PIN incorrecto. Vuelve a entrar.' }; return e; }
  // (Edgar 13/12: con mesas propias abiertas solo no se cambian los potenciadores puestos)
  function libre() { if (D.mesas > 0) throw { message: 'Con mesas abiertas no se cambian los potenciadores puestos: te queda 1 abierta' }; }
  // Los platos del libro son comida japonesa en pixel art, no un calco de los platos del local (Edgar, 9/12)
  var REC = [['matcha-latte', 'Matcha latte', null, [['te', 1], ['leche', 1], ['azucar', 1]], 2], ['onigiri', 'Onigiri', null, [['arroz', 1], ['nori', 1], ['salsas', 1]], 2],
             ['taiyaki', 'Taiyaki', 24, [['masa-taiyaki', 1], ['relleno-dulce', 1]], 3], ['gyozas', 'Gyozas', null, [['masa-gyoza', 1], ['cerdo', 1], ['verduras', 1]], 3],
             ['ramen-shoyu', 'Ramen shoyu', null, [['fideos', 1], ['caldo', 1], ['cerdo', 1], ['naruto', 1], ['cebollin', 1]], 5],
             ['okonomiyaki', 'Okonomiyaki', null, [['empanizado', 1], ['verduras', 1], ['tocineta', 1], ['huevo', 1], ['salsas', 1]], 4]];
  window.__REC = REC;   // (la prueba d4c le agrega 41 recetas un rato)
  var NOM = { 'relleno-dulce': 'Relleno dulce', 'masa-gyoza': 'Masa de gyoza', pollo: 'Pollo', queso: 'Queso', tocineta: 'Tocineta', arroz: 'Arroz', nori: 'Nori',
              salsas: 'Salsas', verduras: 'Verduras' };
  R.mis_estado = function (a) { var e = misEstado(a);
    // un objeto de nivel 1 o más todavía bloqueado: se desbloquea cocinando 2 recetas nuevas
    var bq = ((e.comodines || {}).catalogo || []).find(function (k) { return k.nivel >= 1; }); if (bq) { bq.bloqueo = 'receta'; bq.falta = 2; }
    // la fila del día (Edgar, 10/12): 1 de botín, 1 base y 1 que se desbloquea
    if (e.comodines && e.comodines.catalogo) e.comodines.catalogo = [{ id: 41, nombre: 'Sello Hokage', texto: 'Cada Hokage de tu mesa da +5 puntos de botín más',
      icono: '🔖', efecto: 'bt_hokage', nivel: 0, puntos: 8, dias: 3, bloqueo: null, elige: null }].concat(e.comodines.catalogo.filter(function (k) { return k.id !== 22 && k.id !== 41; }));
    e.mesas_abiertas = D.mesas; e.sin_mesas = true;
    e.drops = { activo: true, nuevos: D.nuevos.filter(function (x) { return D.avisado.indexOf(x.id) < 0; }), mochila: D.cartas.length,
                sin_botin: D.sinBotin.filter(function (x) { return D.botinVisto.indexOf(x.tirada) < 0; }),
                sin_ver: D.cartas.filter(function (c) { return !c.visto; }).length, legendarios: D.legendarios };
    // (lo mismo que el bolso de drp_estado: el Gato de la suerte y el Trébol de packs)
    e.comodines = Object.assign({}, e.comodines, { espacios: D.bolsoEsp, ocupados: 2, activos: [
      { id: 901, comodin: 32, nombre: 'Gato de la suerte', icono: '🐈', efecto: 'drp_suerte', dias: 2, empieza: false, ocupa: true, fuera: false },
      { id: 902, comodin: 35, nombre: 'Trébol de packs', icono: '🃏', efecto: 'drp_trebol', dias: 1, empieza: false, ocupa: true, fuera: false }].concat(D.solo) });
    return e; };
  // (Edgar, 14/12) los de un solo uso esperan en la mochila hasta «Usar» (la prueba d7b los pone): com_usar los activa o los gasta
  D.solo = [];
  R.com_usar = function (a) { quien(a); D.usos = (D.usos || []).concat([{ id: a.p_compra, datos: a.p_datos || {} }]);
    var i = D.solo.findIndex(function (x) { return x.id === a.p_compra; }); if (i < 0) throw { message: 'Ese potenciador ya no está en tu mochila' };
    var x = D.solo[i], gasta = /^(regalo|premio_sorpresa|insignia|cambio)$/.test(x.efecto);
    if (x.elige && !Object.keys(a.p_datos || {}).length) throw { message: 'Elige a una compañera' };
    if (gasta) D.solo.splice(i, 1); else Object.assign(x, { espera: false, fuera: false, elige: null });
    return { id: x.id, mensaje: gasta ? 'Le regalaste 3 tokens a Nami' : 'Activo: cuida tu próxima jugada', gastado: gasta, puntos: M.puntos[1] }; };
  R.drp_estado = function (a) { quien(a); D.pedidos = (D.pedidos || 0) + 1;
    return { juega: true, activo: true, fecha: '2026-12-09', mesas_abiertas: D.mesas, sin_mesas: true, puntos: M.puntos[1],
      semana: { tercios: D.semana, tope: 45, cerrada: D.semana >= 45, abre: '2026-12-14' }, guardado: D.total % 3,
      ajustes: { base: 0.2, tope_suerte: 0.4, factor_plato: 1.5, tope_semana: 15 }, suerte: 1.1, efectos: { suerte: 0.1, bolsillo: false, olfato: false, trebol: true },
      cartas: D.cartas.map(function (c) { if (c.tipo === 'receta') { c.en_libro = D.libro.indexOf(c.receta) >= 0; c.nivel = c.en_libro ? (D.niveles[c.receta] || 1) : null; } return c; }),
      mochila: { espacios: 12 + 4 * D.mejoras, usados: 0, nivel: 1, base: 10, por_nivel: 2, mejora: 4, mejoras: D.mejoras, max_mejoras: 3, precio: precioMochila() },
      cocina: Object.assign({}, D.cocina), objetos: JSON.parse(JSON.stringify(D.objetos)),
      recetas: REC.map(function (r) { return { id: r[0], nombre: r[1], dish_id: r[2], valor: r[4], tiene: D.libro.indexOf(r[0]) >= 0, marcada: D.marcadas[D.marcadas.length - 1] === r[0],
        nivel: D.libro.indexOf(r[0]) >= 0 ? (D.niveles[r[0]] || 1) : null, quema: D.cocina.quema - ((D.niveles[r[0]] || 1) - 1),
        cocinadas: D.cocinadas.filter(function (x) { return x === r[0]; }).length, quemadas: D.quemadas.filter(function (x) { return x === r[0]; }).length,
        ingredientes: r[3].map(function (x) { return { item: x[0], n: x[1], nombre: (I[x[0]] || [])[1] || NOM[x[0]] || x[0], insumos: INS[x[0]] || 'Insumos de ' + x[0] }; }) }; }),
      bolso: { espacios: D.bolsoEsp, ocupados: 2, max: 3, precio: precioBolso(), objetos: [
        { id: 901, comodin: 32, nombre: 'Gato de la suerte', icono: '🐈', texto: 'Cada mesa tuya suma +7 % de botín, y al cocinar se te quema 10 % menos', efecto: 'drp_suerte', dias: 27778, sin_fin: true, empieza: false, fuera: false, movible: true },
        { id: 902, comodin: 35, nombre: 'Trébol de packs', icono: '🃏', texto: 'Packs: 1 de cada 15 botines en vez de 1 de cada 20', efecto: 'drp_trebol', dias: 27778, sin_fin: true, empieza: false, fuera: false, movible: true }] },
      cambio: { precio: D.cambioPrecio, vuelta: D.vuelta },
      expendedora: {
        ingredientes: [D.vuelta % 2 ? { slot: 1, ref: 'fideos', precio: 1, nombre: 'Fideos', tipo: 'ingrediente', rareza: 'comun', zona: 'tokio', icono: 'fideos', tercios: 1, comprado: false }
                         : { slot: 1, ref: 'empanizado', precio: 1, nombre: 'Empanizado', tipo: 'ingrediente', rareza: 'comun', zona: 'edo', icono: 'empanizado', tercios: 1, comprado: false },
                       D.vuelta % 2 ? { slot: 2, ref: 'naruto', precio: 2, nombre: 'Naruto', tipo: 'ingrediente', rareza: 'poco', zona: 'tokio', icono: 'naruto', tercios: 3, comprado: false }
                         : { slot: 2, ref: 'cerdo', precio: 2, nombre: 'Cerdo', tipo: 'ingrediente', rareza: 'poco', zona: 'tokio', icono: 'cerdo', tercios: 3, comprado: false },
                       { slot: 3, ref: 'chashu', precio: 8, nombre: 'Chashu flameado', tipo: 'ingrediente', rareza: 'raro', zona: 'tokio', icono: 'cerdo', tercios: 15, comprado: false }],
        packs: [{ slot: 1, ref: 'pack-special', precio: 12, nombre: 'Special pack', tipo: 'pack', rareza: 'raro', comprado: D.compras.some(function (x) { return x.p_fila === 'packs' && x.p_slot === 1; }) },
                { slot: 2, ref: 'pack-dessert', precio: 7, nombre: 'Dessert pack', tipo: 'pack', rareza: 'poco', zona: 'feria', comprado: false },
                { slot: 3, ref: 'pack-chef', precio: 9, nombre: 'Chef pack', tipo: 'pack', rareza: 'poco', comprado: false }] },
      libro: { paginas: D.libro.length, total: 6 } }; };
  R.drp_visto = function (a) { quien(a); if (a.p_aviso) D.avisado = D.avisado.concat(a.p_ids); else { D.visto = D.visto.concat(a.p_ids);
    D.cartas.forEach(function (c) { if (a.p_ids.indexOf(c.id) >= 0) c.visto = true; }); } return null; };
  R.drp_vender = function (a) { var e = quien(a); var c = D.cartas.find(function (x) { return x.id === a.p_carta; });
    if (!c) throw { message: 'Esa carta ya no está en tu mochila' };
    D.cartas = D.cartas.filter(function (x) { return x !== c; }); D.vendidas.push(c.id);
    var antes = D.total; D.total += c.tercios; D.semana += c.tercios; var g = Math.floor(D.total / 3) - Math.floor(antes / 3); M.puntos[e.id] += g;
    return { carta: c.id, nombre: c.nombre, tercios: c.tercios, ganados: g, puntos: M.puntos[e.id], guardado: D.total % 3, semana: D.semana, tope: 45, cerrada: D.semana >= 45 }; };
  R.drp_abrir = function (a) { quien(a); var c = D.cartas.find(function (x) { return x.id === a.p_carta && x.tipo === 'pack'; });
    if (!c) throw { message: 'Ese pack ya no está en tu mochila' };
    D.cartas = D.cartas.filter(function (x) { return x !== c; }); D.abiertos.push(c.id);
    var n = [carta('fideos'), carta('huevo', 'neon'), carta('maiz'), carta('cerdo'), carta('chashu')];
    n.forEach(function (x) { x.origen = 'pack'; x.visto = false; D.cartas.push(x); });
    return { pack: c.item, nombre: c.nombre, cartas: n }; };
  R.drp_activar = function (a) { quien(a); var c = D.cartas.find(function (x) { return x.id === a.p_carta; });
    // Parte 7: una página repetida sube 1 nivel su receta (en nivel 5 ya no: se vende)
    if (c.tipo === 'receta' && D.libro.indexOf(c.receta) >= 0) { var nv = D.niveles[c.receta] || 1;
      if (nv >= 5) throw { message: 'Esa receta ya está en nivel 5: esta página repetida se vende' };
      D.cartas = D.cartas.filter(function (x) { return x !== c; }); D.niveles[c.receta] = nv + 1;
      return { subio: true, nivel: nv + 1, receta: { id: c.receta, nombre: c.nombre.replace('Receta: ', ''), dish_id: null } }; }
    D.cartas = D.cartas.filter(function (x) { return x !== c; });
    if (c.tipo === 'receta') { D.libro.push(c.receta); return { libro: c.receta, receta: { id: c.receta, nombre: c.nombre.replace('Receta: ', ''), dish_id: 4 }, paginas: D.libro.length, total: 6 }; }
    var n = carta('caldo-eterno'); n.origen = 'especial'; D.cartas.push(n); return { carta: n }; };
  R.drp_cocinar = function (a) { quien(a); var r = REC.find(function (x) { return x[0] === a.p_receta; });
    var rec = { id: r[0], nombre: r[1], dish_id: r[2], ingredientes: r[3].map(function (x) { return { item: x[0], nombre: (I[x[0]] || [])[1] || x[0], n: x[1], insumos: INS[x[0]] || 'Insumos de ' + x[0] }; }) };
    var nv = D.niveles[r[0]] || 1, pq = D.cocina.quema - (nv - 1);
    if (D.quemar) { D.quemadas.push(r[0]); return { quemado: true, quema: pq, receta: rec, usadas: [], puntos: M.puntos[1], nivel: nv }; }
    D.niveles[r[0]] = Math.min(5, nv + 1);
    D.cocinadas.push(r[0]);
    var usar = [];
    r[3].forEach(function (x) { for (var k = 0; k < x[1]; k++) { var c = D.cartas.find(function (y) { return y.tipo === 'ingrediente' && usar.indexOf(y) < 0 && (y.item === x[0] || y.base === x[0]) && y.acabado !== 'neon' && y.acabado !== 'especial'; })
      || D.cartas.find(function (y) { return y.tipo === 'ingrediente' && usar.indexOf(y) < 0 && y.acabado === 'neon'; }); if (c) usar.push(c); } });
    D.cartas = D.cartas.filter(function (x) { return usar.indexOf(x) < 0; });
    var dorado = usar.some(function (x) { return x.acabado === 'dorado'; }), vale = r[4] * (dorado ? 3 : 1);
    var p = { id: ++D.seq, item: 'plato-' + r[0], tipo: 'plato', nombre: r[1], rareza: 'comun', acabado: dorado ? 'dorado' : '', icono: 'plato', receta: r[0], tercios: vale * 3, visto: true, origen: 'cocina' };
    D.cartas.push(p);
    var primera = D.cocinadas.filter(function (x) { return x === r[0]; }).length === 1, nuevos = primera ? D.objetos.proximos : [];
    if (primera) { D.objetos.libres += nuevos.length; D.objetos.proximos = [{ id: 7, nombre: 'Libreta de pedidos', icono: '🗒️' }]; }
    return { plato: p, vale: vale, primera: primera, desbloqueados: nuevos, quema: pq, nivel: D.niveles[r[0]], nivel_antes: nv, subio: nv < 5,
      receta: { id: r[0], nombre: r[1], dish_id: r[2], ingredientes: r[3].map(function (x) { return { item: x[0], nombre: (I[x[0]] || [])[1] || x[0], n: x[1], insumos: INS[x[0]] || 'Insumos de ' + x[0] }; }) },
      usadas: usar.map(function (x) { return x.id; }), puntos: M.puntos[1] }; };
  R.drp_cambiar_maquina = function (a) { var e = quien(a); D.cambios.push(a); var pr = D.cambioPrecio;
    if (M.puntos[e.id] < pr) throw { message: 'Te faltan ' + (pr - M.puntos[e.id]) + ' tokens para cambiar la máquina' };
    M.puntos[e.id] -= pr; D.vuelta++; return { vuelta: D.vuelta, pagado: pr, puntos: M.puntos[e.id], precio: pr }; };
  R.drp_comprar = function (a) { var e = quien(a); D.compras.push(a);
    var precio = a.p_fila === 'packs' ? [12, 7, 9][a.p_slot - 1] : [1, 2, 8][a.p_slot - 1];
    if (M.puntos[e.id] < precio) throw { message: 'Te faltan puntos' }; M.puntos[e.id] -= precio;
    var c = a.p_fila === 'packs' ? carta('pack-tokio') : carta('cerdo'); c.origen = 'tienda'; D.cartas.push(c);
    return { carta: c, puntos: M.puntos[e.id] }; };
  R.drp_ampliar = function (a) { var e = quien(a); D.ampliar.push(a.p_tipo);
    if (a.p_tipo === 'cocina') { var c = D.cocina;
      if (c.precio == null) throw { message: 'Tu Sartén de chef ya está al máximo' };
      if (c.hoy) throw { message: 'Hoy ya subiste tu Sartén de chef: el próximo nivel, la próxima vez que salga' };
      if (M.puntos[e.id] < c.precio) throw { message: 'Te faltan ' + (c.precio - M.puntos[e.id]) + ' tokens' };
      var pago = c.precio; M.puntos[e.id] -= pago; c.nivel++; c.quema = Math.max(c.piso, c.quema - c.mejora); c.precio = c.nivel < 3 ? [25, 50, 75][c.nivel] : null; c.hoy = true;
      return { tipo: 'cocina', pagado: pago, puntos: M.puntos[e.id], precio: c.precio, nivel: c.nivel, quema: c.quema }; }
    var precio = a.p_tipo === 'mochila' ? precioMochila() : precioBolso();
    if (precio == null) throw { message: a.p_tipo === 'mochila' ? 'Tu mochila ya está al máximo' : 'Ya tienes todos los espacios de potenciador' };
    if (M.puntos[e.id] < precio) throw { message: 'Te faltan ' + (precio - M.puntos[e.id]) + ' puntos' };
    M.puntos[e.id] -= precio; if (a.p_tipo === 'mochila') D.mejoras++; else D.bolsoEsp++;
    return { tipo: a.p_tipo, pagado: precio, puntos: M.puntos[e.id], precio: a.p_tipo === 'mochila' ? precioMochila() : precioBolso(),
             espacios: a.p_tipo === 'mochila' ? 12 + 4 * D.mejoras : D.bolsoEsp }; };
  R.drp_marcar = function (a) { quien(a); D.marcadas.push(a.p_receta); return { marcada: a.p_receta }; };
  R.drp_bolso_mover = function (a) { quien(a); libre(); D.mover.push(a); return { id: a.p_compra, fuera: !a.p_dentro, ocupados: 1, espacios: 3 }; };
  R.drp_botin_visto = function (a) { quien(a); D.botinVisto = D.botinVisto.concat(a.p_tiradas); return null; };
  // El botín de la mesa (Edgar, 10/12): 18 puntos de sus platos y +7 % del Gato de la suerte = 25 %
  R.drp_lista = function (a) { quien(a); D.listas.push(a.p_order);
    var items = Object.keys(I).filter(function (k) { return I[k][0] === 'ingrediente'; }).map(function (k) { return { id: k, nombre: I[k][1], rareza: I[k][2], icono: k, zona: I[k][3] }; });
    var nv = D.listaNivel;   // (Parte 7: las Gyozas con su receta en nivel 2 valen 2,4)
    return { zona: 'tokio', zonas: ['tokio', 'feria'], activo: true, puntos: nv ? 18.4 : 18, extra: 7, chance: nv ? 25.4 : 25, por_punto: 1, tope: 200, no_cuenta: false, hecha: null, bento: false,
      detalle: [{ nombre: 'Hokage', n: 1, puntos: 5 }, { nombre: 'Ramen de la casa', n: 2, puntos: 6 }, { nombre: 'Dangos', n: 2, puntos: 4 },
                nv ? { nombre: 'Gyozas', n: 1, puntos: 2.4, nivel: 2 } : { nombre: 'Gyozas', n: 1, puntos: 2 }, { nombre: 'Té verde', n: 1, puntos: 1 }],
      extras: [{ efecto: 'drp_suerte', nombre: 'Gato de la suerte', pct: 7 }], objetos: ['Gato de la suerte'],
      por_botin: { comun: 0.7, poco: 0.22, pack: 0.05, pagina: 0.015, tokens: 0.1, raro: 0.01, leg: 0.005 }, tokens_botin: { min: 1, max: 5 }, items: items.filter(function (i) { return i.zona === 'tokio' || i.zona === 'feria'; }),
      // (Edgar, 14/12: todo lo que puede salir con su dibujo: cada pack con lo suyo y las fichas de póker, con su tirada aparte)
      packs: [{ id: 'pack-tokio', nombre: 'Tokio pack', de_botin: 0.045 }, { id: 'pack-chef', nombre: 'Chef pack', de_botin: 0.003 },
              { id: 'pack-special', nombre: 'Special pack', de_botin: 0.0015 }, { id: 'pack-idol', nombre: 'Idol pack', de_botin: 0.0005 }],
      fichas: { chance: 0.15, items: [{ id: 'ficha-roja', nombre: 'Ficha roja' }, { id: 'ficha-negra', nombre: 'Ficha negra' }, { id: 'ficha-amarilla', nombre: 'Ficha amarilla' }] } }; };
})();`;

(async () => {
  await new Promise((r) => srv.listen(8964, r));
  const b = await chromium.launch();
  const abrir = async (w, h, opc) => {
    // VIDEO=carpeta: graba la tablet (para mostrar un efecto con su sonido); el momento de cada efecto queda en momentos.json
    const vid = process.env.VIDEO && w === 1280 ? { recordVideo: { dir: path.resolve(process.env.VIDEO), size: { width: w, height: h } } } : {};
    const ctx = await b.newContext(Object.assign({ viewport: { width: w, height: h }, hasTouch: true, isMobile: Math.min(w, h) < 600, deviceScaleFactor: CAPT ? 2 : 1 }, vid, opc || {}));
    const p = await ctx.newPage(); p.err = []; p.on("pageerror", (e) => p.err.push(e.message)); p.t0 = Date.now();
    await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(ROOT, "pruebas-navegador/supabase-falso.js"), "utf8") + "\n" + FALSO_MIS + "\n" + EXTRA }));
    await p.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
    await p.goto("http://localhost:8964/pos.html");
    await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
    for (const c of "1111") await p.click(`#pad [data-k="${c}"]`);
    await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(300);
    if (await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
    await p.waitForSelector("#shibuDlg[open]", { timeout: 6000 }).catch(() => {});
    if (await p.isVisible("#shibuDlg")) await p.evaluate(() => document.getElementById("shibuOk").click());
    await p.waitForTimeout(300);
    return p;
  };
  const letras = (p) => p.evaluate(() => document.fonts.ready.then(() => true));
  const perfil = async (p) => { await p.evaluate(() => document.getElementById("btnShibu").click()); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(700); await letras(p); };
  const seccion = async (p, t) => { await p.evaluate((t) => document.querySelector('#perfilLado [data-hub="' + t + '"]').click(), t); await p.waitForTimeout(700); await letras(p); };
  const foto = async (p, n) => { if (CAPT) { fs.mkdirSync(CAPT, { recursive: true }); await p.screenshot({ path: path.join(CAPT, n + ".png") }); } };
  const poll = (p) => p.evaluate(() => shibuPoll(false)).then(() => p.waitForTimeout(500));

  const p = await abrir(1280, 800);
  // ---- d1 Mi perfil: Mochila y Libro
  await perfil(p);
  const tabs = await p.$$eval("#perfilLado [data-hub]", (bs) => bs.map((x) => x.dataset.hub));
  ok(tabs.join(",") === "hoy,ventas,top,logros,mochila,libro,tienda", "Mi perfil trae Mochila y Libro antes de la Expendedora (" + tabs.join(",") + ")");
  ok(/Nuevo/.test(await p.textContent('#perfilLado [data-hub="mochila"]')), "la pestaña Mochila dice «Nuevo» si hay cartas sin ver");
  await seccion(p, "mochila");
  const m1 = await p.evaluate(() => {
    const rs = [...document.querySelectorAll("#perfilBody .drp-ranuras > .drp-ranura")], llenas = rs.filter((x) => x.dataset.dclave);
    const fid = llenas.find((x) => /^Fideos/.test(x.getAttribute("aria-label"))), con = (c) => rs.filter((x) => x.classList.contains(c));
    const pr = document.getElementById("perfilBody").getBoundingClientRect();
    return { llenas: llenas.length, libres: con("libre").length, nivel: con("nivel").length, mejora: con("mejora").length,
      nivelTxt: (con("nivel").find((x) => x.textContent) || {}).textContent || "", mejoraTxt: (con("mejora").find((x) => x.textContent) || {}).textContent || "",
      fideos: fid && fid.querySelector(".dr-cant") ? fid.querySelector(".dr-cant").textContent : "",
      acabados: llenas.map((x) => (x.className.match(/\ba-(neon|dorado|especial)\b/) || [])[1]).filter(Boolean).sort().join(","),
      efectoEnGrilla: /tapa cualquiera|reemplaza|triple|plato ×3|legendario al azar|se vuelve/i.test(document.querySelector("#perfilBody .drp-ranuras").textContent),
      cap: (document.querySelector("#perfilBody .drp-cap") || {}).textContent || "",
      bolso: [...document.querySelectorAll("#perfilBody .drp-bo .drp-ranura")].map((x) => x.dataset.dobj ? "obj" : x.classList.contains("cerrada") ? "cerrada:" + x.textContent : x.classList.contains("libre") ? "libre" : "?").join(","),
      filtros: [...document.querySelectorAll("#perfilBody [data-dfiltro]")].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | "),
      det: (document.querySelector("#perfilBody .drp-det") || {}).textContent || "",
      semana: (document.querySelector("#perfilBody .drp-semana") || {}).textContent || "",
      extras: /Más espacios|Vendiste|se renueva el lunes/.test(document.getElementById("perfilBody").textContent),
      ancho: llenas.length ? Math.round(llenas[0].getBoundingClientRect().width) : 0,
      dibujo: (() => { const r = llenas.find((x) => x.querySelector("img.dc-px")); if (!r) return 0;
        return Math.round(r.querySelector("img.dc-px").getBoundingClientRect().width / r.clientWidth * 100); })(),   // (dentro del borde)
      sale: [...document.querySelectorAll("#perfilBody .drp-ranura, #perfilBody .drp-det, #perfilBody .drp-cap, #perfilBody .drp-bo")].some((x) => {
        const r = x.getBoundingClientRect(); return r.left < pr.left - 1 || r.right > pr.right + 1; }) };
  });
  ok(/18 de 20 espacios/.test(m1.cap), "arriba, los espacios que usa: «18 de 20 espacios» (" + m1.cap + ")");
  ok(m1.llenas === 18 && m1.libres === 2, "18 espacios con cartas (las iguales juntas) y 2 libres (" + m1.llenas + " y " + m1.libres + ")");
  ok(m1.nivel === 2 && /Nivel 2/.test(m1.nivelTxt) && /150 XP/.test(m1.nivelTxt), "2 espacios cerrados que se abren en el nivel 2 (150 de experiencia: " + m1.nivelTxt + ")");
  ok(m1.mejora === 0 && !m1.mejoraTxt, "la mochila ya no vende espacios: sin los cerrados «+4» de la Mochila más grande, que se compra en la expendedora (Parte 5)");
  ok(m1.fideos === "×4", "los 4 fideos van en un espacio ×4 (" + m1.fideos + ")");
  ok(m1.acabados === "dorado,especial,neon" && !m1.efectoEnGrilla, "el neón, el dorado y el especial se ven en su espacio, pero lo que hacen no se lee en la grilla (" + m1.acabados + ")");
  ok(m1.bolso === "obj,obj", "el bolso: el Gato y el Trébol en sus 2 espacios, sin el 3.º a la venta: se compra en la expendedora (Parte 5) (" + m1.bolso + ")");
  ok(/Todo 25/.test(m1.filtros) && /Ingredientes 20/.test(m1.filtros) && /Recetas 2/.test(m1.filtros) && /Platos 1/.test(m1.filtros) && /Packs 2/.test(m1.filtros),
    "los filtros con cuántas hay (" + m1.filtros + ")");
  ok(/Toca un espacio/.test(m1.det), "al lado, «Toca un espacio» hasta que toca una carta");
  // (Edgar, 13/12: la mochila sin la leyenda de «Más espacios» ni la venta de la semana, que se ve al vender; los dibujos más grandes)
  ok(!m1.semana && !m1.extras, "la mochila ya no muestra «Más espacios» ni «Vendiste … de 15 tokens»");
  ok(m1.ancho >= 84 && m1.dibujo >= 78, "los espacios de la mochila son grandes y el dibujo ocupa casi todo (" + m1.ancho + " px, dibujo " + m1.dibujo + " %)");
  ok(!m1.sale, "nada de la mochila se sale del panel");
  await foto(p, "01-mochila");
  // Sin fecha límite (Parte 3, Edgar 12/12): lo del bolso dice «∞» y, al tocarlo, que no vence
  await p.click('#perfilBody .drp-ranura.obj[data-dobj="901"]'); await p.waitForTimeout(200);
  const nv = await p.evaluate(() => ({ marca: [...document.querySelectorAll("#perfilBody .drp-ranura.obj .dr-dias")].map((x) => x.textContent).join(","),
    det: (document.querySelector("#perfilBody .drp-det .dd-cuantas") || {}).textContent || "" }));
  ok(nv.marca === "∞,∞" && nv.det === "", "lo puesto no vence: «∞» en su espacio; al tocarlo dice solo lo que hace (Edgar, 13/12) (" + JSON.stringify(nv) + ")");
  await foto(p, "01b-bolso-no-vence");
  // Los ingredientes en pixel art (Edgar, 9/12): cada espacio lleva su dibujo propio de 32 × 32, sin suavizar
  const ingPx = await p.evaluate(() => [...document.querySelectorAll("#perfilBody .drp-ranura.t-ingrediente")].map((c) => {
    const im = c.querySelector("img.dc-px"), r = im && im.getBoundingClientRect();
    return { ok: !!im && im.complete && im.naturalWidth === 32, src: im ? im.getAttribute("src") : "", ancho: r ? Math.round(r.width) : 0,
      nitido: !!im && /pixelated|crisp-edges/.test(getComputedStyle(im).imageRendering) };
  }));
  ok(ingPx.length > 0 && ingPx.every((x) => x.ok && x.nitido && x.ancho >= 44) && new Set(ingPx.map((x) => x.src)).size === ingPx.length,
    "los ingredientes de la mochila son pixel art, cada uno con su dibujo (" + ingPx.length + " espacios, " + (ingPx[0] || {}).ancho + " px de ancho)");

  // ---- d2 Tocar un espacio: al lado, la carta con lo que es y sus botones
  const tocar = (re) => p.evaluate((re) => [...document.querySelectorAll("#perfilBody .drp-ranura[data-dclave]")].find((c) => new RegExp(re).test(c.getAttribute("aria-label"))).click(), re);
  const detalle = () => p.evaluate(() => {
    const d = document.querySelector("#perfilBody .drp-det"), b = d && d.querySelector("[data-daccion]"), pb = document.getElementById("perfilBody").getBoundingClientRect(), r = d.getBoundingClientRect();
    return { txt: d.textContent, boton: b ? b.textContent : "", sel: (document.querySelector("#perfilBody .drp-ranura.sel") || {}).getAttribute ? document.querySelector("#perfilBody .drp-ranura.sel").getAttribute("aria-label") : "",
      sale: r.left < pb.left - 1 || r.right > pb.right + 1 };
  });
  // Lo que hace el neón se lee solo al tocarlo (Edgar, 9/12)
  await tocar("^Caldo, .*neón"); await p.waitForTimeout(300);
  const dn = await detalle();
  ok(/Neón: al cocinar, reemplaza cualquier ingrediente que te falte/.test(dn.txt) && /NEÓN/.test(dn.txt), "al tocar el caldo neón se lee lo que hace (" + dn.txt.replace(/\s+/g, " ").slice(0, 120) + ")");
  await foto(p, "02a-neon");
  await tocar("^Té, .*dorado"); await p.waitForTimeout(300);
  ok(/el plato vale el triple/.test((await detalle()).txt), "al tocar el té dorado se lee que el plato vale el triple");
  await tocar("^Masa de taiyaki, .*especial"); await p.waitForTimeout(300);
  const de = await detalle();
  ok(/legendario al azar/.test(de.txt) && /Activar/.test(de.txt), "al tocar la masa especial se lee que se vuelve un legendario y sale «Activar»");
  await tocar("^Fideos"); await p.waitForTimeout(300);
  const fi = await detalle();
  ok(/^Fideos/.test(fi.sel) && !/Tienes 4/.test(fi.txt) && /Va en tu receta Ramen shoyu/.test(fi.txt) && fi.boton === "Vender por 1/3 token" && !fi.sale,
    "al tocar los fideos, al lado: en qué receta va (solo lo que hace, Edgar 13/12) y «Vender por 1/3 token» (" + fi.boton + ")");
  await foto(p, "02-vender");
  await p.evaluate(() => document.querySelector('#perfilBody .drp-det [data-daccion="vender"]').click());
  await p.waitForTimeout(1200);
  const v2 = await p.evaluate(() => ({ vendidas: window.__DRP.vendidas.length,
    pila: (([...document.querySelectorAll("#perfilBody .drp-ranura[data-dclave]")].find((c) => /^Fideos/.test(c.getAttribute("aria-label"))) || document.body).querySelector(".dr-cant") || {}).textContent || "" }));
  ok(v2.vendidas === 1 && v2.pila === "×3", "vender llama a drp_vender y la pila baja a ×3 (" + v2.pila + ")");

  // ---- d3 Abrir un pack
  await p.evaluate(() => document.querySelector('#perfilBody [data-dfiltro="packs"]').click()); await p.waitForTimeout(300);
  const px = await p.evaluate(() => [...document.querySelectorAll("#perfilBody .drp-ranura.t-pack")].map((c) => {
    const i = c.querySelector("img.dr-pack");
    return { src: i ? i.getAttribute("src") : "", ok: !!i && i.complete && i.naturalWidth === 60 && i.naturalHeight === 80, nom: c.getAttribute("aria-label") };
  }));
  ok(px.length === 2 && px.every((x) => x.ok) && px.map((x) => x.nom).join(",") === "Tokio pack,Chef pack" && /assets\/drops\/pack-tokio\.png/.test(px[0].src),
    "los packs de la mochila son pixel art (60 × 80) en su espacio (" + px.map((x) => x.nom).join(", ") + ")");
  await p.evaluate(() => document.querySelector("#perfilBody .drp-ranura.t-pack").click()); await p.waitForTimeout(250);
  const dpk = await p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det"), n = d.querySelector(".dp-nom"); return { nom: n ? n.textContent : "", ve: !!n && n.offsetHeight > 0, txt: d.textContent }; });
  ok(dpk.nom === "Tokio pack" && dpk.ve && /5 cartas de ramen, postres y bebidas/.test(dpk.txt) && !/Se abre en tu mochila/.test(dpk.txt) && /Abrir/.test(dpk.txt),
    "al tocar el pack, al lado sale con su nombre, lo que trae y «Abrir»");
  await foto(p, "03a-packs");
  await p.evaluate(() => document.querySelector('#perfilBody .drp-det [data-daccion="abrir"]').click());
  await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(400);
  // (Parte 5) Primero el pack solo: se toca, tiembla y se rompe, y salen las cartas
  const pk0 = await p.evaluate(() => ({ pack: !!document.querySelector("#drpDlg [data-dpack] img"), cartas: document.querySelectorAll("#drpDlg .drp-carta").length,
    txt: (document.querySelector("#drpDlg .dap-txt") || {}).textContent || "", sub: (document.querySelector("#drpDlg .dd-sub") || {}).textContent || "" }));
  ok(pk0.pack && pk0.cartas === 0 && /Toca el pack para abrirlo/.test(pk0.txt) && /5 cartas adentro/.test(pk0.sub),
    "al abrir un pack sale primero el pack solo, con su dibujo: «5 cartas adentro» y «Toca el pack para abrirlo» (" + pk0.sub + ")");
  await foto(p, "03b-pack-cerrado");
  await p.evaluate(() => document.querySelector("#drpDlg [data-dpack]").click()); await p.waitForTimeout(250);
  ok(await p.evaluate(() => !!document.querySelector("#drpDlg .drp-abre.abriendo") && document.querySelector("#drpDlg [data-dpack]").disabled),
    "al tocarlo tiembla y se abre (y no se puede tocar dos veces)");
  await p.waitForSelector("#drpDlg .drp-cartas", { timeout: 5000 });
  ok((await p.$$("#drpDlg .drp-carta.dorso")).length === 5, "salen sus 5 cartas tapadas");
  await p.waitForSelector("#drpDlg .drp-carta.dorso.siguiente.espera", { timeout: 8000 }); await p.waitForTimeout(150);
  const pkm = await p.evaluate(() => ({ tapadas: document.querySelectorAll("#drpDlg .drp-carta.dorso").length, sub: (document.querySelector("#drpDlg .dd-sub") || {}).textContent || "" }));
  ok(pkm.tapadas === 1 && /La última es la más rara/.test(pkm.sub), "se dan vuelta solas una por una y la última espera brillando a que la toquen (" + pkm.sub + ")");
  await foto(p, "03-pack");
  await p.evaluate(() => document.querySelector("#drpDlg .drp-carta.dorso.siguiente").click()); await p.waitForTimeout(450);
  const pk = await p.evaluate(() => ({ tapadas: document.querySelectorAll("#drpDlg .drp-carta.dorso").length, ultima: (document.querySelector("#drpDlg .drp-carta.ultima .dc-n") || {}).textContent,
    listo: [...document.querySelectorAll("#drpDlg [data-dboton]")].map((x) => x.textContent).join(",") }));
  ok(pk.tapadas === 0 && pk.ultima === "Chashu flameado" && pk.listo === "Listo", "al tocarla sale la más rara (el chashu), la última, y queda «Listo»");
  await p.click('#drpDlg [data-dboton="0"]'); await p.waitForTimeout(500);

  // ---- d4 El libro y cocinar
  await seccion(p, "libro");
  // El libro es un recetario en pixel art (Edgar, 9/12: «el libro no parece un libro»): el dibujo del libro abierto de fondo,
  // el índice en las páginas 1 y 2, dos páginas por receta, las esquinas para pasar la hoja, la cinta del índice y el buscador
  const hoja = () => p.evaluate(() => {
    const izq = document.querySelector("#perfilBody .db-abierto > .db-hoja.izq"), der = document.querySelector("#perfilBody .db-abierto > .db-hoja.der");
    const b = der && der.querySelector("[data-dcocinar]"), plato = izq && izq.querySelector(".db-plato img");
    return { titulo: izq && izq.querySelector("h3") ? izq.querySelector("h3").textContent : "", falta: !!(izq && izq.classList.contains("falta")),
      indice: !!(izq && izq.classList.contains("db-ind")),
      plato: !!plato && plato.complete && plato.naturalWidth === 48,
      iconos: der ? [...der.querySelectorAll("li img.db-ing")].filter((i) => i.complete && i.naturalWidth === 32).length : 0,
      lineas: der ? der.querySelectorAll("li").length : 0, neon: der ? der.querySelectorAll("li .neon").length : 0, no: der ? der.querySelectorAll("li .no").length : 0,
      boton: b ? b.textContent : "", off: b ? b.disabled : null,
      prev: document.querySelector('#perfilBody .db-esq[data-dlibro="prev"]').disabled, next: document.querySelector('#perfilBody .db-esq[data-dlibro="next"]').disabled };
  });
  const libro = await p.evaluate(() => {
    const l = document.querySelector("#perfilBody .db-libro"), r = l.getBoundingClientRect(), fondo = getComputedStyle(l, "::before");
    return { ancho: Math.round(r.width), alto: Math.round(r.height), dibujo: /libro\.png/.test(fondo.backgroundImage), nitido: /pixelated/.test(fondo.imageRendering),
      lista: [...document.querySelectorAll("#perfilBody .db-ind li button")].map((x) => (x.classList.contains("falta") ? "?" : "") + x.querySelector(".db-i-nom").textContent + " " + x.querySelector(".db-i-pag").textContent).join("|"),
      cuenta: (document.querySelector("#perfilBody .db-cuenta") || {}).textContent };
  });
  ok(libro.dibujo && libro.nitido && libro.ancho === 760 && libro.alto === 480, "el libro es el dibujo en pixel art del recetario abierto, 4 veces más grande y sin suavizar (" + libro.ancho + " × " + libro.alto + ")");
  const h0 = await hoja();
  ok(h0.indice && h0.prev === true && h0.next === false, "abre en el índice (páginas 1 y 2): la esquina de atrás está apagada");
  ok(libro.lista === "Matcha latte 3|???? 5|???? 7|???? 9|Ramen shoyu 11|Okonomiyaki 13" && libro.cuenta === "3 de 6 recetas",
    "el índice: las 3 recetas que tiene con su página y 3 por descubrir («???»); «3 de 6 recetas» (" + libro.lista + ")");
  await p.click('#perfilBody .db-ind [data-dlibro="i:0"]'); await p.waitForTimeout(700);
  const h1 = await hoja();
  ok(h1.titulo === "Matcha latte" && h1.plato && h1.lineas === 3 && h1.iconos === 3 && h1.off === false && h1.prev === false,
    "del índice salta al Matcha latte: a la izquierda el plato en pixel art (48 × 48), a la derecha lo que lleva con el dibujo de cada ingrediente (" + h1.iconos + " de " + h1.lineas + "), y «Cocinar»");
  await p.click('#perfilBody .db-esq[data-dlibro="next"]'); await p.waitForTimeout(150);
  const vuelta = await p.evaluate(() => { const v = document.querySelector("#perfilBody .db-vuelta"); return v ? v.className + "|" + v.querySelectorAll(".db-cara").length : ""; });
  await p.waitForTimeout(600);
  const h2 = await hoja();
  ok(vuelta === "db-vuelta der|2", "la esquina da vuelta la hoja como en un libro (una hoja con sus dos caras que gira) (" + vuelta + ")");
  ok(h2.falta && h2.titulo === "???", "la receta 2 todavía no está en su libro («???»)");
  await foto(p, "04c-libro-falta");
  await p.click('#perfilBody .db-marca'); await p.waitForTimeout(700);
  ok((await hoja()).indice, "la cinta «Índice» vuelve al índice");
  await p.click('#perfilBody .db-ind [data-dlibro="i:4"]'); await p.waitForTimeout(700);
  const h4 = await hoja();
  ok(h4.titulo === "Ramen shoyu" && h4.plato && h4.off === false && h4.no === 0, "salta al Ramen shoyu y se puede cocinar (el caldo eterno sirve en lugar del caldo)");
  await foto(p, "04-libro");
  await p.click('#perfilBody .db-esq[data-dlibro="next"]'); await p.waitForTimeout(700);
  const h5 = await hoja();
  ok(h5.titulo === "Okonomiyaki" && h5.neon === 2 && h5.no === 2 && h5.off && h5.boton === "Faltan 2" && h5.next === true,
    "en el Okonomiyaki los 2 neón tapan 2 de los 4 que faltan y el botón dice «Faltan 2»; es la última hoja (" + h5.neon + " neón, " + h5.no + " faltan)");
  await foto(p, "04b-libro-okonomiyaki");
  await p.fill("#drpLibroBuscar", "gyoza"); await p.waitForTimeout(400);
  const bq0 = await p.textContent("#drpLibroRes");
  await p.fill("#drpLibroBuscar", "fideo"); await p.waitForTimeout(700);
  const bq1 = await p.textContent("#drpLibroRes"), hb = await hoja();
  ok(/Ninguna receta tuya/.test(bq0) && /1 receta/.test(bq1) && hb.titulo === "Ramen shoyu",
    "el buscador encuentra por ingrediente solo las recetas que tiene («gyoza»: ninguna; «fideo»: el ramen) (" + bq0 + " / " + bq1 + ")");
  await p.fill("#drpLibroBuscar", ""); await p.waitForTimeout(300);
  await p.click('#perfilBody .db-marca'); await p.waitForTimeout(700);
  await foto(p, "04a-libro-indice");
  await p.click('#perfilBody .db-ind [data-dlibro="i:0"]'); await p.waitForTimeout(700);
  ok((await hoja()).titulo === "Matcha latte", "desde el índice vuelve al Matcha latte");
  // Se quema y desbloquea (Edgar, 9/12): la hoja dice cuánto se quema hoy y qué objetos desbloquea la 1.ª vez que salga
  const qd = await p.evaluate(() => { const h = document.querySelector("#perfilBody .db-hoja.izq:not(.db-ind)");
    return { quema: (h.querySelector(".db-quema") || {}).textContent || "", desb: (h.querySelector(".db-desb") || {}).textContent || "",
             px: [...h.querySelectorAll(".db-desb img.obj-px")].filter((i) => i.naturalWidth === 32).length }; });
  ok(qd.quema === "Se quema el 50 %" && qd.desb === "Si te sale, desbloquea Delantal estrella" && qd.px === 1,
    "la hoja de la receta dice «Se quema el 50 %» y qué objetos desbloquea si le sale (con su dibujo) (" + qd.quema + " · " + qd.desb + ")");
  // Cocinar (Edgar, 9/12): primero la ruleta con las dos chances juntas; la aguja da la vuelta y frena en lo que salió
  const mom = {}, momento = (k) => { if (process.env.VIDEO) { mom[k] = (Date.now() - p.t0) / 1000; fs.writeFileSync(path.join(path.resolve(process.env.VIDEO), "momentos.json"), JSON.stringify(mom)); } };
  const aguja = () => p.evaluate(() => { const g = document.querySelector("#drpDlg .dd-aguja"), m = g && /rotate\(([-\d.]+)/.exec(g.getAttribute("transform") || ""); return m ? Number(m[1]) : null; });
  momento("listo");
  await p.evaluate(() => { window.__son = []; var t0 = SON.tocar;
    SON.tocar = function (n, o) { var r = t0.call(SON, n, o); window.__son.push(n + ":" + r + ":" + (SON.listo() ? "audio" : "sin-audio")); return r; };
    document.querySelector('#perfilBody [data-dcocinar="matcha-latte"]').click(); });
  await p.waitForSelector("#drpDlg[open] .dd-ruleta"); await p.waitForTimeout(350);
  const r1 = await p.evaluate(() => ({ t: document.querySelector("#drpDlg h2").textContent, figs: document.querySelectorAll("#drpDlg .dd-ruleta").length,
    sub: (document.querySelector("#drpDlg .dd-sub") || {}).textContent || "",
    arcos: document.querySelectorAll("#drpDlg .dd-ruleta .ok, #drpDlg .dd-ruleta .mal").length, botones: document.querySelectorAll("#drpDlg .dd-bot button").length,
    ley: [...document.querySelectorAll("#drpDlg .dd-leyenda span")].map((x) => x.textContent).join(" | ") }));
  const a1 = await aguja(); await p.waitForTimeout(250); const a2 = await aguja();
  ok(r1.t === "Cocinando Matcha latte…" && r1.figs === 1 && r1.arcos === 2 && r1.ley === "Sale 50 % | Se quema 50 %" && r1.botones === 0 && a1 !== null && a2 !== a1,
    "cocinar: sale el reloj del horno con las dos chances juntas (dorado sale, fuego se quema) y la perilla gira (" + r1.ley + " · " + a1 + "° → " + a2 + "°)");
  ok(r1.sub === "Nivel 1 · ¿Sale o se quema?", "Parte 7: la ruleta dice el nivel del plato (" + r1.sub + ")");
  await foto(p, "05a-ruleta");
  await p.waitForFunction(() => document.querySelector("#drpDlg .dd-ruleta-caja.listo"), null, { timeout: 6000 });
  const a3 = await aguja(), sl = await p.evaluate(() => ({ t: document.querySelector("#drpDlg h2").textContent, sub: document.querySelector("#drpDlg .dd-sub").textContent,
    sello: document.querySelector("#drpDlg .dd-sello").textContent }));
  mom.listo_ang = a3; momento("listo_fin");
  ok(sl.t === "¡Te salió!" && sl.sub === "Saliendo del horno…" && sl.sello === "¡LISTO!" && a3 > 0 && a3 < 180, "si sale, la perilla frena en lo dorado y sale el sello «¡LISTO!» (" + a3 + "°)");
  await p.waitForTimeout(450); await foto(p, "05a2-listo");
  await p.waitForFunction(() => /Aprendiste/.test(document.querySelector("#drpDlg h2").textContent), null, { timeout: 4000 }); await p.waitForTimeout(400);
  const ck = await p.evaluate(() => ({ t: document.querySelector("#drpDlg h2").textContent, vale: (document.querySelector("#drpDlg .dd-sub") || {}).textContent }));
  ok(ck.t === "¡Aprendiste el Matcha latte!" && /vale 6 tokens \(dorado: el triple\)/.test(ck.vale), "después: «¡Aprendiste el Matcha latte!», y con el té dorado vale el triple (" + ck.vale + ")");
  const sube1 = await p.evaluate(() => ({ t: (document.querySelector("#drpDlg .dd-nivel") || {}).textContent || "", si: document.querySelectorAll("#drpDlg .dd-nivel .db-rayas i.si").length }));
  ok(sube1.t === "¡Subió a nivel 2!" && sube1.si === 2, "Parte 7: al salir bien, «¡Subió a nivel 2!» con 2 de 5 rayitas (" + sube1.t + ")");
  const sn = await p.evaluate(() => window.__son.filter((x) => /^(ruleta|horno|quemado):/.test(x)));
  ok(sn.join(",") === "ruleta:true:audio,horno:true:audio" || sn.join(",") === "ruleta:false:sin-audio,horno:false:sin-audio",
    "suenan los tics de la ruleta y el «¡ding!» del horno (" + sn.join(", ") + ")");
  await foto(p, "05-cocina");
  await p.waitForTimeout(1300);
  const ob = await p.evaluate(() => { const a = document.getElementById("logroAviso"); return a ? { t: a.textContent, px: !!a.querySelector("img.obj-px"), obj: a.classList.contains("obj") } : null; });
  ok(ob && ob.obj && /POTENCIADOR DESBLOQUEADO/.test(ob.t) && /Delantal estrella/.test(ob.t) && /En la máquina/.test(ob.t) && ob.px,
    "la receta nueva desbloquea potenciadores: sale el aviso «POTENCIADOR DESBLOQUEADO» (como el de los logros) con su dibujo (" + (ob && ob.t) + ")");
  await foto(p, "05b-objeto-desbloqueado");
  await p.click('#drpDlg [data-dboton="1"]'); await p.waitForTimeout(400);
  // Si se quema: la aguja frena en el rojo; el plato quemado, el sello y Shibu riéndose, sin la explicación larga
  momento("quemado");
  await p.evaluate(() => { window.__DRP.quemar = true; window.__son = []; drpCocinar("okonomiyaki"); });
  await p.waitForFunction(() => /Se quemó/.test((document.querySelector("#drpDlg h2") || {}).textContent || ""), null, { timeout: 6000 });
  const a4 = await aguja(); mom.quemado_ang = a4; momento("quemado_fin");
  await p.waitForTimeout(1700);   // que Shibu termine de saltar y de reírse
  const qm = await p.evaluate(() => ({ sub: (document.querySelector("#drpDlg .dd-sub") || {}).textContent, caja: !!document.querySelector("#drpDlg .dd-ruleta-caja.quemado"),
    img: ((document.querySelector("#drpDlg .dd-r-plato img") || {}).naturalWidth) || 0, plato: ((document.querySelector("#drpDlg .dd-r-plato img") || {}).getAttribute || (() => ""))
      .call(document.querySelector("#drpDlg .dd-r-plato img"), "src") || "", parrafo: !!document.querySelector("#drpDlg .dd-ruleta-caja p:not(.dd-leyenda)"),
    sello: (document.querySelector("#drpDlg .dd-sello") || {}).textContent || "", botones: [...document.querySelectorAll("#drpDlg .dd-bot button")].map((x) => x.textContent).join(","),
    shibu: (document.querySelector("#drpDlg .dd-q-shibu img") || { getAttribute: function () { return ""; } }).getAttribute("src") || "",
    jaja: (document.querySelector("#drpDlg .dd-jaja") || {}).textContent || "" }));
  ok(qm.caja && /no salió nada/.test(qm.sub) && /Cocina 1 receta/.test(qm.sub) && /plato-quemado/.test(qm.plato) && qm.img === 48 && !qm.parrafo && qm.sello === "¡SE QUEMÓ!" &&
    a4 >= 180 && a4 < 360 && qm.botones === "Listo", "si se quema: la perilla frena en el fuego, «¡Se quemó!», el plato quemado y el sello, sin la explicación larga (" + a4 + "°)");
  ok(/gafas-riendo/.test(qm.shibu) && qm.jaja === "¡JAJAJA!", "si se quema, sale Shibu riéndose (" + qm.shibu + ")");
  const son = await p.evaluate(() => window.__son.filter((x) => /^(ruleta|horno|quemado):/.test(x)));
  ok(son.join(",") === "ruleta:true:audio,quemado:true:audio" || son.join(",") === "ruleta:false:sin-audio,quemado:false:sin-audio",
    "si se quema suenan la ruleta y el chisporroteo con las notas que caen (" + son.join(", ") + ")");
  await foto(p, "05c-se-quemo");
  await p.evaluate(() => { window.__DRP.quemar = false; }); await p.click('#drpDlg [data-dboton="0"]'); await p.waitForTimeout(400);
  // ---- Parte 7 (Edgar, 13/12): el nivel de cada receta. El Matcha latte salió bien una vez: nivel 2 (2 de 5 rayitas) y se
  // quema 1 % menos; la quemada no sube (el Okonomiyaki sigue en 1). Un plato de la carta dice lo que suma de botín
  await p.evaluate(() => drpPide(true)); await p.waitForTimeout(400);
  const lv = await p.evaluate(() => { const hoja = (i) => { DRP.libroI = i; drpLibroPinta(""); const h = document.querySelector("#perfilBody .db-hoja.izq:not(.db-ind)");
      return { t: (h.querySelector("h3") || {}).textContent || "", n: (h.querySelector(".db-nivel") || {}).textContent || "", si: h.querySelectorAll(".db-nivel .db-rayas i.si").length,
               rayas: h.querySelectorAll(".db-nivel .db-rayas i").length, q: (h.querySelector(".db-quema") || {}).textContent || "" }; };
    return { matcha: hoja(0), okono: hoja(5) }; });
  ok(lv.matcha.t === "Matcha latte" && lv.matcha.n === "Nivel 2" && lv.matcha.si === 2 && lv.matcha.rayas === 5 && lv.matcha.q === "Se quema el 49 %"
    && lv.okono.t === "Okonomiyaki" && lv.okono.n === "Nivel 1" && lv.okono.si === 1 && lv.okono.q === "Se quema el 50 %",
    "Parte 7: el Matcha latte salió bien y pasó al nivel 2 (2 de 5 rayitas; se quema el 49 %); el Okonomiyaki se quemó y sigue en 1 (" + lv.matcha.n + " · " + lv.matcha.q + " / " + lv.okono.n + ")");
  await p.evaluate(() => { window.__DRP.libro.push("taiyaki"); window.__DRP.niveles.taiyaki = 3; return drpPide(true); }); await p.waitForTimeout(400);
  const lt = await p.evaluate(() => { DRP.libroI = 2; drpLibroPinta(""); const h = document.querySelector("#perfilBody .db-hoja.izq:not(.db-ind)");
    const n = (h.querySelector(".db-nivel") || {}).textContent || "", tip = (h.querySelector(".db-nivel") || { getAttribute: () => "" }).getAttribute("title") || "";
    DRP.libroI = -1; drpLibroPinta("");
    return { n: n, tip: tip, ind: [...document.querySelectorAll("#perfilBody .db-ind li button")].map((b) => b.textContent.replace(/\s+/g, " ").trim()) }; });
  ok(/^Nivel 3· \+30 % de botín$/.test(lt.n) && /10 % de los puntos de botín de este plato/.test(lt.tip)
    && lt.ind.some((t) => /^Matcha latteNv 2/.test(t)) && lt.ind.some((t) => /^TaiyakiNv 3/.test(t)) && lt.ind.some((t) => /^\?\?\?\d/.test(t)),
    "Parte 7: el Taiyaki (plato de la carta) en nivel 3 dice «+30 % de botín»; el índice dice el nivel de cada receta que tiene y nada en las que faltan (" + lt.n + " · " + lt.ind.slice(0, 3).join(" | ") + ")");
  await foto(p, "05d-indice-niveles");
  await p.evaluate(() => { window.__DRP.libro = window.__DRP.libro.filter((x) => x !== "taiyaki"); delete window.__DRP.niveles.taiyaki; return drpPide(true); }); await p.waitForTimeout(300);
  // La página repetida del Matcha latte (ya en el libro, nivel 2): «Subir al nivel 3» o «Vender»; al subir, «¡Subió de nivel!»
  await seccion(p, "mochila"); await p.waitForTimeout(300);
  await p.evaluate(() => { DRP.filtro = "todo"; DRP.sel = null; drpRedibuja(); }); await p.waitForTimeout(300);
  const hay = await p.evaluate(() => { const ls = [...document.querySelectorAll("#perfilBody .drp-ranura[data-dclave]")], c = ls.find((x) => /Matcha latte/.test(x.getAttribute("aria-label") || ""));
    if (c) { c.click(); return ""; } return ls.map((x) => x.getAttribute("aria-label")).join(" | "); });
  ok(hay === "", "Parte 7: la página repetida del Matcha latte está en la mochila" + (hay ? " (no está: " + hay.slice(0, 300) + ")" : ""));
  await p.waitForTimeout(250);
  const rp = await p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det");
    return { txt: d.textContent, botones: [...d.querySelectorAll("[data-daccion]")].map((b) => b.dataset.daccion + ":" + b.textContent.trim()).join(" | ") }; });
  ok(/Sube tu receta al nivel 3\./.test(rp.txt) && /^subir:Subir al nivel 3 \| vender:Vender/.test(rp.botones),
    "Parte 7: la página repetida dice que sube su receta al nivel 3 (solo lo que hace, Edgar 13/12) y tiene «Subir» y «Vender» (" + rp.botones + ")");
  await foto(p, "05e-repetida");
  await p.evaluate(() => document.querySelector('#perfilBody .drp-det [data-daccion="subir"]').click());
  await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(400);
  const sd = await p.evaluate(() => ({ t: document.querySelector("#drpDlg h2").textContent, sub: (document.querySelector("#drpDlg .dd-sub") || {}).textContent || "",
    n: (document.querySelector("#drpDlg .dd-nivel") || {}).textContent || "", si: document.querySelectorAll("#drpDlg .dd-nivel .db-rayas i.si").length,
    niv: window.__DRP.niveles["matcha-latte"] }));
  ok(sd.t === "¡Subió de nivel!" && sd.sub === "Tu receta Matcha latte pasó al nivel 3." && sd.n === "Nivel 3+3 % de que salga" && sd.si === 3 && sd.niv === 3,
    "Parte 7: al usarla, «¡Subió de nivel!»: el Matcha latte pasa al nivel 3 (" + sd.sub + " · " + sd.n + ")");
  await foto(p, "05f-subio-nivel");
  await p.click('#drpDlg [data-dboton="1"]'); await p.waitForTimeout(400);

  // ---- d4c Con los platos del menú (Parte 6, Edgar 13/12) el libro tiene 47 recetas: el índice ocupa 3 hojas (la 1.ª con
  // el título, la cuenta y 7 + 9 recetas; las otras, 9 + 9), las recetas empiezan en la página 7, las esquinas pasan por las 3
  // hojas del índice y el buscador, desde el índice, va a la hoja donde está lo que encontró
  await p.evaluate(() => {
    const R = window.__REC, D = window.__DRP;
    window.__REC_ANTES = R.slice(); window.__LIBRO_ANTES = D.libro.slice(); DRP.libroI = -1;
    for (let k = 0; k < 41; k++) R.push(["menu-" + k, "Plato " + (k + 1), null, [["te", 1], ["azucar", 1]], 1]);
    D.libro.push("menu-20", "menu-40");
    return drpPide(true);
  });
  await seccion(p, "mochila"); await seccion(p, "libro");
  const ind = () => p.evaluate(() => {
    const hs = [...document.querySelectorAll("#perfilBody .db-abierto > .db-hoja")];
    // (el nombre y la página, sin el «Nv» de la Parte 7)
    const sinNv = (li) => li ? [...li.querySelectorAll(".db-i-nom, .db-i-pag")].map((x) => x.textContent).join("") : "";
    return { paginas: hs.map((h) => h.getAttribute("aria-label")).join(" / "), filas: hs.map((h) => h.querySelectorAll("li").length).join("+"),
      tit: hs[0] && hs[0].querySelector("h3") ? hs[0].querySelector("h3").textContent : "", cuenta: (hs[0] && hs[0].querySelector(".db-cuenta") || {}).textContent || "",
      primera: sinNv(hs[0] && hs[0].querySelector("li")), ultima: sinNv([...document.querySelectorAll("#perfilBody .db-abierto .db-ind li")].pop()),
      nums: [...document.querySelectorAll("#perfilBody .db-abierto > .db-hoja > .db-num")].map((x) => x.textContent).join(","),
      prev: document.querySelector('#perfilBody .db-esq[data-dlibro="prev"]').disabled, next: document.querySelector('#perfilBody .db-esq[data-dlibro="next"]').disabled,
      marca: document.querySelector("#perfilBody .db-marca").getAttribute("aria-current") === "true",
      // (la última receta de cada página queda dentro de la hoja y encima del número de página)
      cabe: hs.every((h) => { const li = [...h.querySelectorAll("li")].pop(), n = h.querySelector(".db-num"); if (!li || !n) return true;
        const a = li.getBoundingClientRect(), b = n.getBoundingClientRect(), r = h.getBoundingClientRect(); return a.bottom <= b.top + 1 && a.bottom <= r.bottom; }) };
  });
  const tiene = await p.evaluate(() => window.__DRP.libro.filter((id) => window.__REC.some((r) => r[0] === id)).length);
  const i1 = await ind();
  ok(i1.paginas === "Página 1: índice / Página 2: índice" && i1.filas === "7+9" && i1.tit === "Recetario" && i1.cuenta === tiene + " de 47 recetas" &&
     i1.primera === "Matcha latte7" && i1.ultima === "???37" && i1.prev === true && i1.next === false && i1.marca && i1.cabe,
    "d4c: con 47 recetas, la 1.ª hoja del índice: título, «" + i1.cuenta + "», 7 + 9 recetas y la primera receta en la página 7 (" + JSON.stringify(i1) + ")");
  await foto(p, "04d-libro-indice-1");
  await p.click('#perfilBody .db-esq[data-dlibro="next"]'); await p.waitForTimeout(150);
  const giro1 = await p.evaluate(() => (document.querySelector("#perfilBody .db-vuelta") || {}).className || "");
  await p.waitForTimeout(600);
  const i2 = await ind();
  ok(giro1 === "db-vuelta der" && i2.paginas === "Página 3: índice / Página 4: índice" && i2.filas === "9+9" && i2.tit === "" && i2.cuenta === "" &&
     i2.primera === "???39" && i2.nums === "3,4" && i2.prev === false && i2.next === false && i2.marca && i2.cabe,
    "d4c: la esquina pasa a la 2.ª hoja del índice (páginas 3 y 4, 9 + 9, sin título) dando vuelta la hoja hacia adelante (" + JSON.stringify(i2) + ")");
  await foto(p, "04e-libro-indice-2");
  await p.click('#perfilBody .db-esq[data-dlibro="next"]'); await p.waitForTimeout(700);
  const i3 = await ind();
  ok(i3.paginas === "Página 5: índice / Página 6: índice" && i3.filas === "9+4" && i3.ultima === "Plato 4199" && i3.nums === "5,6" && i3.cabe,
    "d4c: la 3.ª hoja del índice (páginas 5 y 6) termina en la última receta, en la página 99 (" + JSON.stringify(i3) + ")");
  await foto(p, "04f-libro-indice-3");
  await p.click('#perfilBody .db-esq[data-dlibro="next"]'); await p.waitForTimeout(700);
  const r0 = await p.evaluate(() => ({ t: (document.querySelector("#perfilBody .db-abierto > .db-hoja.izq h3") || {}).textContent,
    nums: [...document.querySelectorAll("#perfilBody .db-abierto > .db-hoja > .db-num")].map((x) => x.textContent).join(","),
    marca: document.querySelector("#perfilBody .db-marca").getAttribute("aria-current") }));
  ok(r0.t === "Matcha latte" && r0.nums === "7,8" && r0.marca === null, "d4c: después del índice, la primera receta en las páginas 7 y 8 (" + JSON.stringify(r0) + ")");
  await p.click('#perfilBody .db-esq[data-dlibro="prev"]'); await p.waitForTimeout(150);
  const giro2 = await p.evaluate(() => (document.querySelector("#perfilBody .db-vuelta") || {}).className || "");
  await p.waitForTimeout(600);
  ok(giro2 === "db-vuelta izq" && (await ind()).paginas === "Página 5: índice / Página 6: índice",
    "d4c: hacia atrás vuelve a la última hoja del índice, dando vuelta la hoja hacia atrás (" + giro2 + ")");
  await p.click('#perfilBody .db-marca'); await p.waitForTimeout(700);
  ok((await ind()).paginas === "Página 1: índice / Página 2: índice", "d4c: la cinta «Índice» vuelve a la 1.ª hoja del índice");
  await p.fill("#drpLibroBuscar", "plato 41"); await p.waitForTimeout(700);
  const bq = await ind(), res = await p.textContent("#drpLibroRes");
  const visibles = await p.evaluate(() => [...document.querySelectorAll("#perfilBody .db-abierto .db-ind li button:not(.fuera)")]
    .map((x) => [...x.querySelectorAll(".db-i-nom, .db-i-pag")].map((y) => y.textContent).join("")).join("|"));
  ok(bq.paginas === "Página 5: índice / Página 6: índice" && visibles === "Plato 4199" && /1 receta/.test(res),
    "d4c: el buscador, desde el índice, va a la hoja donde está lo que encontró y lo resalta (" + visibles + " · " + res + ")");
  await p.click('#perfilBody .db-ind [data-dlibro="i:46"]'); await p.waitForTimeout(700);
  const r46 = await p.evaluate(() => ({ t: (document.querySelector("#perfilBody .db-abierto > .db-hoja.izq h3") || {}).textContent,
    nums: [...document.querySelectorAll("#perfilBody .db-abierto > .db-hoja > .db-num")].map((x) => x.textContent).join(","),
    next: document.querySelector('#perfilBody .db-esq[data-dlibro="next"]').disabled }));
  ok(r46.t === "Plato 41" && r46.nums === "99,100" && r46.next === true, "d4c: del índice salta a la receta 47, en las páginas 99 y 100, la última hoja (" + JSON.stringify(r46) + ")");
  await p.fill("#drpLibroBuscar", ""); await p.waitForTimeout(300);
  // (vuelve al libro de 6 recetas para lo que sigue)
  await p.evaluate(() => { const R = window.__REC; R.length = 0; R.push(...window.__REC_ANTES); window.__DRP.libro = window.__LIBRO_ANTES; DRP.libroI = -1; return drpPide(true); });
  await seccion(p, "mochila"); await seccion(p, "libro");
  ok((await ind()).cuenta === tiene - 2 + " de 6 recetas", "d4c: de vuelta, el libro de 6 recetas en una sola hoja de índice");

  // ---- d5 La expendedora de 4 filas y la bandeja
  await seccion(p, "tienda"); await p.waitForTimeout(600);
  const vm = await p.evaluate(() => ({ filas: [...document.querySelectorAll("#vmSlots .vm-fila-tit")].map((x) => x.firstChild.textContent.trim()).join(" | "),
    cods: [...document.querySelectorAll("#vmSlots .vm-slot")].map((s) => (s.querySelector(".vm-etiqueta b, .cc-cab b") || {}).textContent).join(","),
    bandeja: document.querySelectorAll("#drpBandeja .drp-carta").length }));
  ok(vm.filas === "A · Comida | B · Potenciadores | C · Ingredientes | D · Packs | E · Mejoras", "la máquina tiene 5 filas de arriba hacia abajo (" + vm.filas + ")");
  ok(vm.cods === "A1,A2,A3,B1,B2,B3,C1,C2,C3,D1,D2,D3,E1,E2,E3", "3 casillas por fila: A1 a E3 (" + vm.cods + ")");
  // Parte 6 (Edgar, 13/12): en la fila de comida, el plato que tiene su receta en el libro sale con su dibujo en pixel art (sin el
  // marco blanco de las fotos y sin suavizar); los que no, con la foto del menú
  await p.waitForFunction(() => { const i = document.querySelector("#vmSlots img.px-plato"); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 5000 }).catch(() => {});
  const filaA = await p.evaluate(() => [...document.querySelectorAll("#vmSlots .vm-slot")].filter((s) => /^A/.test((s.querySelector(".vm-etiqueta b") || {}).textContent || "")).map((s) => {
    const i = s.querySelector(".vm-prod img"), n = s.querySelector(".vm-nombre").textContent;
    if (!i) return n + ":sin imagen";
    const cs = getComputedStyle(i), r = i.getBoundingClientRect();
    return n + ":" + (i.classList.contains("px-plato") ? "px " + i.getAttribute("src").replace("assets/drops/", "") + " " + i.naturalWidth + " " + cs.imageRendering + " " +
      cs.borderTopWidth + " " + cs.objectFit + (r.height >= 60 ? " grande" : " " + Math.round(r.height) + "px") : "foto " + i.getAttribute("src").replace("assets/dishes/", ""));
  }).join(" | "));
  ok(filaA === "Refresco:foto refresco.webp | Taiyaki:px plato-taiyaki.png 48 pixelated 0px contain grande | Amaterasu:foto amaterasu.webp",
    "fila de comida: el Taiyaki (su receta está en el libro) sale con su dibujo en pixel art; el Refresco y el Amaterasu, con su foto (" + filaA + ")");
  ok(vm.bandeja > 5, "abajo, la bandeja con sus cartas para vender (" + vm.bandeja + " pilas)");
  const rec = await p.textContent("#vmRecibo");
  ok(/ESPACIOS DE POTENCIADOR · 2 DE 2/.test(rec) && /Gato de la suerte/.test(rec) && /Trébol de packs/.test(rec), "el recibo de la máquina dice qué lleva en sus espacios de potenciador (" + rec.replace(/\s+/g, " ").trim() + ")");
  await foto(p, "06-expendedora");
  // Cada oferta, al deslizar el vidrio hasta ella, muestra su nombre y su etiqueta dentro del vidrio y sin que nada las tape. Desde la
  // Parte 5 el código (arriba a la izquierda) y el precio (abajo a la derecha) van encima del dibujo, como pegatinas: lo de arriba
  // en ese punto tiene que ser la pegatina; el nombre va debajo del dibujo, sin cruzarlo
  const tapadas = await p.evaluate(async () => {
    const mal = [], cruza = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    for (const s of document.querySelectorAll("#vmSlots .vm-slot:not(.vacio)")) {
      if (!s.querySelector(".vm-etiqueta")) continue;
      s.scrollIntoView({ block: "center" }); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const cod = s.querySelector(".vm-etiqueta b").textContent, arte = s.querySelector(".vm-prod > *"), vr = (s.closest(".vm-estantes") || s.parentNode).getBoundingClientRect();
      for (const sel of [".vm-etiqueta b", ".vm-etiqueta > span", ".vm-nombre"]) {
        const el = s.querySelector(sel); if (!el) continue;
        const r = el.getBoundingClientRect();
        if (sel === ".vm-nombre") { if (arte && cruza(arte.getBoundingClientRect(), r)) mal.push(cod + sel + " tapada"); }
        else { const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!t || !el.contains(t)) mal.push(cod + sel + " tapada"); }
        if (r.top < vr.top - 1 || r.bottom > vr.bottom + 1) mal.push(cod + sel + " fuera del vidrio");
      }
    }
    return mal;
  });
  ok(tapadas.length === 0, "cada oferta muestra su nombre y su etiqueta sin que la carta las tape" + (tapadas.length ? ": " + tapadas.join(" | ") : ""));
  if (process.env.DEPURA) console.log(await p.evaluate(() => [...document.querySelectorAll("#vmSlots .vm-slot.drp")].map((s) => {
    const a = s.querySelector(".vm-prod > *").getBoundingClientRect(), v = s.querySelector(".vm-prod").getBoundingClientRect();
    return s.querySelector(".vm-etiqueta b").textContent + " prod " + Math.round(v.width) + "x" + Math.round(v.height) + " arte " + Math.round(a.width) + "x" + Math.round(a.height);
  }).join("\n")));
  await p.evaluate(() => { const s = [...document.querySelectorAll("#vmSlots .vm-slot")].find((x) => /C2/.test(x.textContent)); s.scrollIntoView({ block: "center" }); });
  await p.waitForTimeout(300); await foto(p, "06c-ingredientes");
  const maqPx = await p.evaluate(() => [...document.querySelectorAll("#vmSlots .vm-slot.drp .vm-ficha.t-ingrediente")].map((c) => {
    const im = c.querySelector("img.dc-px"); return !!im && im.complete && im.naturalWidth === 32 && /assets\/drops\/ing-[a-z0-9-]+\.png$/.test(im.getAttribute("src"));
  }));
  ok(maqPx.length > 0 && maqPx.every(Boolean), "los ingredientes de la máquina también son pixel art (" + maqPx.length + ")");
  await p.evaluate(() => { const s = [...document.querySelectorAll("#vmSlots .vm-slot")].find((x) => /D1/.test(x.textContent)); s.scrollIntoView(); s.click(); });
  await p.waitForTimeout(300);
  const bb = await p.$("#vmComprar"); const bx = await bb.boundingBox();
  await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.waitForTimeout(1400); await p.mouse.up();
  await p.waitForTimeout(2600);
  const cp = await p.evaluate(() => ({ compras: JSON.stringify(window.__DRP.compras.map((x) => [x.p_fila, x.p_slot])), msg: document.getElementById("vmMsg").textContent }));
  ok(cp.compras === '[["packs",1]]' && /VA A TU MOCHILA/.test(cp.msg), "mantener el botón con el D1 compra el Special pack (drp_comprar packs 1) y va a la mochila (" + cp.msg + ")");
  // Las mejoras (Edgar, 9/12; desde la Parte 5 la mochila ya no las vende): la fila E; la Mochila más grande se compra ahí
  await p.evaluate(() => vmVeFila("mejoras")); await p.waitForTimeout(900);
  const ir = await p.evaluate(() => { const h = document.querySelector('#vmSlots [data-fila="mejoras"]'), v = document.querySelector("#vmSlots").getBoundingClientRect(), r = h && h.getBoundingClientRect();
    return { tab: HUB.tab, ve: !!r && r.top >= v.top - 2 && r.top < v.bottom - 40 }; });
  ok(ir.tab === "tienda" && ir.ve, "la fila de las mejoras (E) de la expendedora (" + JSON.stringify(ir) + ")");
  const mj = await p.evaluate(() => [...document.querySelectorAll("#vmSlots .vm-slot.mejora")].map((s) => s.querySelector(".vm-etiqueta").textContent + " " + s.querySelector(".vm-nombre").textContent +
    (s.querySelector(".vm-mejora img") && s.querySelector(".vm-mejora img").naturalWidth === 32 ? " px" : "")).join(" | "));
  ok(mj === "E150 Mochila más grande px | E240 Espacio de potenciador px | E325 Sartén de chef px",
    "la fila E: la Mochila más grande (50 tokens, la 3.ª), el Espacio de potenciador (40) y, hoy que sale, la Sartén de chef (25), en pixel art (" + mj + ")");
  const bqr = await p.evaluate(() => { const s = document.querySelector("#vmSlots .vm-slot.com.b-receta"); return s ? (s.querySelector(".vm-bloq") || {}).textContent : ""; });
  ok(bqr === "🔒 2 recetas", "un objeto todavía bloqueado dice cuántas recetas nuevas faltan para desbloquearlo (" + bqr + ")");
  await p.evaluate(() => window.__DRP.dar(80)); await poll(p); await p.waitForTimeout(400);
  await p.evaluate(() => { const s = [...document.querySelectorAll("#vmSlots .vm-slot")].find((x) => /E1/.test(x.textContent)); s.scrollIntoView({ block: "center" }); s.click(); });
  await p.waitForTimeout(300);
  ok(/\+4 espacios en tu mochila, para siempre/.test(await p.textContent("#vmInfo")), "al elegir la Mochila más grande la tarjeta dice qué da");
  const bb2 = await (await p.$("#vmComprar")).boundingBox();
  await p.mouse.move(bb2.x + bb2.width / 2, bb2.y + bb2.height / 2); await p.mouse.down(); await p.waitForTimeout(1400); await p.mouse.up();
  await p.waitForTimeout(2600);
  const am = await p.evaluate(() => ({ ampliar: window.__DRP.ampliar.join(","), msg: document.getElementById("vmMsg").textContent,
    e1: ([...document.querySelectorAll("#vmSlots .vm-slot.mejora")][0] || {}).textContent || "" }));
  ok(am.ampliar === "mochila" && /TU MOCHILA AHORA TIENE 24 ESPACIOS/.test(am.msg), "mantener el botón compra la Mochila más grande (drp_ampliar) y ahora tiene 24 espacios (" + am.msg + ")");
  ok(/Al máximo/.test(am.e1) && /MÁX/.test(am.e1), "con las 3 compradas, la Mochila más grande dice «Al máximo» (" + am.e1.replace(/\s+/g, " ").trim() + ")");
  await foto(p, "06d-mejoras");
  // ---- d5b «Cambiar» la máquina (Parte 5; Edgar, 13/12: 5 tokens cada vez, sin límite)
  const ingDe = () => p.evaluate(() => vmItems().filter((t) => t && t.fila === "ingredientes").map((t) => t.ref).join(","));
  const cb0 = await p.evaluate(() => { const b = document.getElementById("vmCambiar"); return b ? { txt: b.textContent.replace(/\s+/g, " ").trim(), aria: b.getAttribute("aria-label"),
    letrero: !!b.closest(".vm-letrero") } : null; });
  ok(!!cb0 && /Cambiar/.test(cb0.txt) && /5/.test(cb0.txt) && cb0.aria === "Cambiar la máquina por 5 tokens" && cb0.letrero,
    "d5b: en el letrero de la máquina está «Cambiar» con su precio, 5 tokens (" + JSON.stringify(cb0) + ")");
  const ing0 = await ingDe(), pts0 = await p.evaluate(() => SHIBU.est.puntos);
  await p.evaluate(() => document.getElementById("vmCambiar").click()); await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(300);
  const dc = await p.evaluate(() => ({ t: document.querySelector("#drpDlg h2").textContent, sub: (document.querySelector("#drpDlg .dd-sub") || {}).textContent || "",
    bot: [...document.querySelectorAll("#drpDlg button")].map((x) => x.textContent).join(","), llamadas: window.__DRP.cambios.length }));
  ok(dc.t === "¿Cambiar la máquina?" && /otros potenciadores, ingredientes y packs de hoy, solo para ti/.test(dc.sub) && /La comida y las mejoras no cambian/.test(dc.sub)
    && /Cambiar por 5 tokens/.test(dc.bot) && /\bNo\b/.test(dc.bot) && dc.llamadas === 0,
    "d5b: antes pide confirmación, sin cobrar todavía: qué cambia (potenciadores, ingredientes y packs, solo para ella) y qué no (" + dc.sub + ")");
  await foto(p, "06e-cambiar");
  await p.evaluate(() => document.querySelector('#drpDlg [data-dacc="vmcambiar"]').click());
  await p.waitForFunction(() => /Lo nuevo es solo para ti, hasta mañana\./.test(document.getElementById("vmGlobo").textContent), null, { timeout: 15000 }).catch(() => {});
  const dc2 = await p.evaluate(() => ({ llamadas: window.__DRP.cambios.length, pts: SHIBU.est.puntos, dlg: document.getElementById("drpDlg").open,
    globo: document.getElementById("vmGlobo").textContent, msg: document.getElementById("vmMsg").textContent }));
  const ing1 = await ingDe();
  ok(dc2.llamadas === 1 && dc2.pts === pts0 - 5 && !dc2.dlg && ing1 !== ing0 && /^fideos,naruto,/.test(ing1) && /MIRA LO NUEVO/.test(dc2.msg)
    && /¡Cambié la máquina! Lo nuevo es solo para ti, hasta mañana\./.test(dc2.globo),
    "d5b: al confirmar llama una vez a drp_cambiar_maquina, cobra 5 tokens y la máquina muestra lo nuevo; Shibu dice que es solo para ella, hasta mañana (" + ing0 + " → " + ing1 + ")");
  // El precio lo manda la base: si cambia, el botón también
  await p.evaluate(() => { window.__DRP.cambioPrecio = 7; return drpPide(true).then(() => vmSaldo()); }); await p.waitForTimeout(200);
  ok(await p.evaluate(() => document.getElementById("vmCambiar").getAttribute("aria-label") === "Cambiar la máquina por 7 tokens" && /7/.test(document.querySelector("#vmCambiar b").textContent)),
    "d5b: el precio sale de la base (drp_estado → cambio.precio): con 7, el botón dice 7");
  await p.evaluate(() => { window.__DRP.cambioPrecio = 5; return drpPide(true).then(() => vmSaldo()); });
  // Sin los tokens: Shibu avisa y no pregunta ni cobra
  const sobra = await p.evaluate(() => { const n = window.__MIS.puntos[1]; window.__MIS.puntos[1] = 3; return n; }); await poll(p); await p.waitForTimeout(300);
  await p.evaluate(() => document.getElementById("vmCambiar").click());
  await p.waitForFunction(() => /Cambiar la máquina cuesta 5 tokens: te faltan tokens\./.test(document.getElementById("vmGlobo").textContent), null, { timeout: 10000 }).catch(() => {});
  ok(await p.evaluate(() => !document.getElementById("drpDlg").open && window.__DRP.cambios.length === 1
      && /Cambiar la máquina cuesta 5 tokens: te faltan tokens\./.test(document.getElementById("vmGlobo").textContent)),
    "d5b: con menos de 5 tokens, Shibu dice cuánto cuesta y no pregunta ni llama a la base");
  await p.evaluate((n) => { window.__MIS.puntos[1] = n; }, sobra); await poll(p); await p.waitForTimeout(300);
  // La Sartén de chef: dice cuánto baja y se compra igual que las otras mejoras
  await p.evaluate(() => window.__DRP.dar(60)); await poll(p); await p.waitForTimeout(400);
  await p.evaluate(() => { const s = [...document.querySelectorAll("#vmSlots .vm-slot")].find((x) => /E3/.test(x.textContent)); s.scrollIntoView({ block: "center" }); s.click(); });
  await p.waitForTimeout(300);
  ok(/Cada nivel baja 10 % lo que se quema al cocinar, para siempre\./.test(await p.textContent("#vmInfo")) && !/Llevas|se te quema el/.test(await p.textContent("#vmInfo")),
    "al elegir la Sartén de chef la tarjeta dice solo cuánto baja cada nivel (Edgar, 13/12)");
  const bb3 = await (await p.$("#vmComprar")).boundingBox();
  await p.mouse.move(bb3.x + bb3.width / 2, bb3.y + bb3.height / 2); await p.mouse.down(); await p.waitForTimeout(1400); await p.mouse.up();
  await p.waitForTimeout(2600);
  const sa = await p.evaluate(() => ({ ampliar: window.__DRP.ampliar.join(","), msg: document.getElementById("vmMsg").textContent,
    e3: ([...document.querySelectorAll("#vmSlots .vm-slot.mejora")][2] || {}).textContent || "" }));
  ok(/cocina/.test(sa.ampliar) && /SARTÉN DE CHEF SUBIÓ AL NIVEL 1: AHORA SE TE QUEMA UN 10 % MENOS/.test(sa.msg) && /Ya subió hoy/.test(sa.e3),
    "mantener el botón sube la Sartén al nivel 1 (ahora se quema un 10 % menos) y hoy ya no se sube otra vez (" + sa.msg + " · " + sa.e3.replace(/\s+/g, " ").trim() + ")");
  // La bandeja: «Vender cartas ↓» baja hasta ella; tocar una carta saca su pestaña «Vender» entera (no la corta la fila)
  await p.evaluate(() => document.getElementById("vmIrVender").click()); await p.waitForTimeout(700);
  await p.evaluate(() => document.querySelectorAll("#drpBandeja .drp-carta")[1].click()); await p.waitForTimeout(400);
  const bj = await p.evaluate(() => {
    const a = document.querySelector("#drpBandeja .drp-carta.sel .drp-acciones"), f = document.getElementById("drpBandejaCartas");
    if (!a) return null;
    const r = a.getBoundingClientRect(), fr = f.getBoundingClientRect(), pb = document.getElementById("perfilBody").getBoundingClientRect();
    return { txt: a.textContent, entera: r.top >= fr.top - 1 && r.bottom <= fr.bottom + 1 && r.left >= fr.left - 1 && r.right <= fr.right + 1, ve: r.top >= pb.top && r.bottom <= pb.bottom };
  });
  ok(bj && /Vender por/.test(bj.txt) && bj.entera && bj.ve, "en la bandeja la pestaña «Vender» sale entera y a la vista (" + JSON.stringify(bj) + ")");
  await foto(p, "06b-bandeja");
  await p.evaluate(() => document.querySelector("#drpBandeja .drp-carta.sel").click()); await p.waitForTimeout(300);
  // Arrastrar una carta de la bandeja a la máquina la vende
  const antes = await p.evaluate(() => window.__DRP.vendidas.length);
  const c0 = await (await p.$("#drpBandeja .drp-carta")).boundingBox(), sala = await (await p.$("#perfilBody .vm-sala")).boundingBox();
  await p.mouse.move(c0.x + c0.width / 2, c0.y + c0.height / 2); await p.mouse.down();
  for (let k = 1; k <= 8; k++) { await p.mouse.move(c0.x + c0.width / 2, c0.y + c0.height / 2 - k * 40); await p.waitForTimeout(30); }
  await p.mouse.move(sala.x + sala.width / 2, sala.y + sala.height / 3); await p.mouse.up();
  await p.waitForTimeout(1300);
  ok((await p.evaluate(() => window.__DRP.vendidas.length)) === antes + 1, "arrastrar una carta de la bandeja a la máquina la vende");
  await p.evaluate(() => document.getElementById("perfilClose").click()); await p.waitForTimeout(400);

  // ---- d6 El aviso del drop
  await p.evaluate(() => { window.__DRP.nuevos = [{ id: 8001, item: "caldo", tipo: "ingrediente", nombre: "Caldo", rareza: "poco", zona: "tokio", acabado: "", icono: "caldo", origen: "mesa", order_id: 77, mesa: "Tokio 3", chance: 18 },
    { id: 8002, item: "fideos", tipo: "ingrediente", nombre: "Fideos", rareza: "comun", zona: "tokio", acabado: "neon", icono: "fideos", origen: "mesa", order_id: 77, mesa: "Tokio 3", chance: 18 }]; });
  await poll(p);
  await p.waitForTimeout(500);
  const av = await p.evaluate(() => { const el = document.getElementById("drpAviso"), r = el && el.getBoundingClientRect();
    return { ve: !!el && el.classList.contains("ve"), txt: el ? el.textContent : "", pe: el ? getComputedStyle(el).pointerEvents : "", arriba: r ? r.top < 60 : false }; });
  ok(av.ve && /BOTÍN DE LA MESA · 18 %/.test(av.txt) && /Tokio 3 soltó 2 cartas/.test(av.txt) && /Caldo/.test(av.txt),
    "al cobrar sale el aviso arriba: «BOTÍN DE LA MESA · 18 %», «¡Tokio 3 soltó 2 cartas!» y sus nombres (" + av.txt + ")");
  ok(av.pe === "none" && av.arriba, "el aviso no recibe toques (no tapa la comanda) y va arriba");
  await foto(p, "07-aviso");
  await p.waitForTimeout(3600);
  const av2 = await p.evaluate(() => ({ ve: document.getElementById("drpAviso").classList.contains("ve"), avisado: window.__DRP.avisado.slice().sort().join(",") }));
  ok(!av2.ve && av2.avisado === "8001,8002", "se va solo en unos 3 segundos y la base lo marca avisado");
  await p.evaluate(() => { window.__DRP.nuevos = [{ id: 8003, item: "caldo-eterno", tipo: "ingrediente", nombre: "Caldo eterno", rareza: "leg", zona: "tokio", acabado: "", icono: "caldo", origen: "mesa", order_id: 78, mesa: "Edo 2" }]; });
  await poll(p); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.getElementById("drpAviso").classList.contains("leg")), "un legendario sale en el aviso morado");
  await foto(p, "08-legendario");
  await p.waitForTimeout(4800);
  await p.evaluate(() => { window.__DRP.nuevos = [{ id: 8004, item: "maiz", tipo: "ingrediente", nombre: "Maíz", rareza: "comun", zona: "tokio", acabado: "", icono: "maiz", origen: "mesa", order_id: 79, mesa: "Tokio 1", perdida: true }]; });
  await poll(p); await p.waitForTimeout(500);
  const avp = await p.evaluate(() => { const el = document.getElementById("drpAviso"); return { txt: el.textContent, tachada: !!el.querySelector(".drp-nombre.perdida") }; });
  ok(/Tu mochila está llena: se perdió Maíz/.test(avp.txt) && avp.tachada, "con la mochila llena, el aviso dice qué se perdió y lo muestra tachado (" + avp.txt + ")");
  await foto(p, "08b-perdida");
  await p.waitForTimeout(4800);
  // Tokens directos (Edgar, 15/12): «¡Tokio 2 soltó una carta y 3 tokens!» con el chip dorado «+3 tokens»; solo tokens, «soltó 1 token»
  await p.evaluate(() => { window.__DRP.nuevos = [{ id: 8005, item: "tokens", tipo: "tokens", nombre: "Tokens", rareza: "poco", zona: null, acabado: "", icono: "token", origen: "mesa", order_id: 82, mesa: "Tokio 2", chance: 9, tokens: 3 },
    { id: 8006, item: "fideos", tipo: "ingrediente", nombre: "Fideos", rareza: "comun", zona: "tokio", acabado: "", icono: "fideos", origen: "mesa", order_id: 82, mesa: "Tokio 2", chance: 9 }]; });
  await poll(p); await p.waitForTimeout(500);
  const avt = await p.evaluate(() => { const el = document.getElementById("drpAviso"), ch = el.querySelector(".drp-nombre.r-tokens"); return { txt: el.textContent, chip: ch ? ch.textContent : "" }; });
  ok(/Tokio 2 soltó una carta y 3 tokens!/.test(avt.txt) && avt.chip === "+3 tokens" && /Fideos/.test(avt.txt),
    "tokens directos: «¡Tokio 2 soltó una carta y 3 tokens!» con el chip dorado «+3 tokens» (" + avt.txt + ")");
  await foto(p, "08d-tokens");
  await p.waitForTimeout(3600);
  await p.evaluate(() => { window.__DRP.nuevos = [{ id: 8007, item: "tokens", tipo: "tokens", nombre: "Tokens", rareza: "poco", zona: null, acabado: "", icono: "token", origen: "mesa", order_id: 83, mesa: "Edo 3", chance: 11, tokens: 1 }]; });
  await poll(p); await p.waitForTimeout(500);
  const avt1 = await p.evaluate(() => document.getElementById("drpAviso").textContent);
  ok(/Edo 3 soltó 1 token!/.test(avt1), "solo tokens: «¡Edo 3 soltó 1 token!» (" + avt1 + ")");
  await p.waitForTimeout(3600);
  // Secreto 77 (Edgar, 15/12): la cuenta quedó justo en $77,00 → «SECRETO 77 · ¡La cuenta de Edo 1 dio $77,00!» con la ficha
  await p.evaluate(() => { window.__DRP.nuevos = [{ id: 8008, item: "ficha-roja", tipo: "ficha", nombre: "Ficha roja", rareza: "poco", zona: null, acabado: "", icono: "ficha-roja", origen: "especial", order_id: 84, mesa: "Edo 1", secreto: "77" }]; });
  await poll(p); await p.waitForTimeout(500);
  const av77 = await p.evaluate(() => { const el = document.getElementById("drpAviso"); return { ve: el.classList.contains("ve"), txt: el.textContent }; });
  ok(av77.ve && /SECRETO 77/.test(av77.txt) && /La cuenta de Edo 1 dio \$77,00!/.test(av77.txt) && /Ficha roja/.test(av77.txt),
    "secreto 77: «SECRETO 77 · ¡La cuenta de Edo 1 dio $77,00!» con la ficha que ganó (" + av77.txt + ")");
  await foto(p, "08e-secreto77");
  await p.waitForTimeout(4800);
  ok((await p.evaluate(() => window.__DRP.avisado.indexOf(8008) >= 0)), "secreto 77: la base lo marca avisado");
  // Sin botín (Edgar, 10/12): las mesas que no soltaron nada salen juntas, con la chance que tenían, y suena distinto
  await p.evaluate(() => { window.__son = []; window.__DRP.sinBotin = [{ tirada: 9001, order_id: 80, mesa: "Tokio 4", chance: 6, puntos: 6 },
    { tirada: 9002, order_id: 81, mesa: "Edo 1", chance: 12.5, puntos: 12.5 }]; });
  await poll(p); await p.waitForTimeout(500);
  const sb = await p.evaluate(() => { const el = document.getElementById("drpAviso"); return { ve: el.classList.contains("ve"), sin: el.classList.contains("sin"), txt: el.textContent,
    son: window.__son.join(",") }; });
  ok(sb.ve && sb.sin && /SIN BOTÍN ESTA VEZ/.test(sb.txt) && /2 mesas no soltaron nada/.test(sb.txt) && /Tokio 4 · 6 %/.test(sb.txt) && /Edo 1 · 12,5 %/.test(sb.txt)
    && /^sinbotin:/.test(sb.son), "sin botín: un solo aviso gris para las dos mesas, con la chance de cada una y su sonido (" + sb.txt + " | " + sb.son + ")");
  await foto(p, "08c-sin-botin");
  await p.waitForTimeout(3600);
  ok((await p.evaluate(() => window.__DRP.botinVisto.slice().sort().join(","))) === "9001,9002", "y la base las marca avisadas: no vuelve a salir");
  await poll(p); await p.waitForTimeout(400);
  ok(!(await p.evaluate(() => document.getElementById("drpAviso").classList.contains("ve"))), "en el siguiente sondeo ya no sale");

  // ---- d7 Con una mesa propia abierta (Edgar, 13/12): la mochila se ve y se usa igual; solo los potenciadores puestos no se cambian
  await p.evaluate(() => { window.__DRP.mesas = 1; }); await poll(p);
  await perfil(p); await seccion(p, "mochila");
  const m7 = await p.evaluate(() => ({ txt: document.querySelector("#perfilBody").textContent, cartas: document.querySelectorAll("#perfilBody .drp-ranura[data-dclave]").length,
    sub: (document.querySelector("#perfilBody .drp-bo .dbo-tit") || {}).textContent || "" }));
  ok(!/Termina tus mesas/.test(m7.txt) && m7.cartas > 0 && /^Espacios de potenciador2\/2Solo hacen efecto los puestos$/.test(m7.sub),
    "d7: con una mesa abierta la mochila se ve igual, con sus cartas y sus espacios de potenciador («2/2», Edgar 14/12) (" + m7.cartas + " · " + m7.sub + ")");
  await foto(p, "09a-con-mesa");
  await p.evaluate(() => { const o = document.querySelector('#perfilBody .drp-ranura.obj[data-dobj="901"]'); if (o) o.click(); }); await p.waitForTimeout(300);
  const d7 = await p.evaluate(() => { const b = document.querySelector("#perfilBody .drp-det.obj [data-dbolso]"), n = document.querySelector("#perfilBody .drp-det.obj .dd-mesas");
    return { boton: b ? b.textContent + (b.disabled ? " (apagado)" : "") : "", nota: n ? n.textContent : "" }; });
  ok(d7.boton === "Guardar en la mochila (apagado)" && /no se ponen ni se sacan potenciadores/.test(d7.nota),
    "d7: al tocar un potenciador puesto, «Guardar en la mochila» está apagado y dice por qué (" + JSON.stringify(d7) + ")");
  await foto(p, "09-con-mesa");
  // (Parte 4: los juegos se abren con las fichas de la mochila: con una mesa abierta también, Edgar 13/12)
  await p.evaluate(() => drpJugarFicha({ item: "ficha-roja", nombre: "Ficha roja" }, 1)); await p.waitForTimeout(600);
  ok(await p.evaluate(() => document.getElementById("jgoDlg").open && !document.getElementById("drpDlg").open),
    "d7: y la ficha de póker abre su juego igual, sin aviso de mesas");
  // (al cerrar el juego de una ficha vuelve a la mochila: se cierra después)
  await p.evaluate(() => { const j = document.getElementById("jgoDlg"); if (j.open) j.close(); }); await p.waitForTimeout(600);
  await p.evaluate(() => { if (document.getElementById("perfilDlg").open) document.getElementById("perfilDlg").close(); window.__DRP.mesas = 0; });
  await poll(p);

  // ---- d7b (Edgar, 14/12: «los items que se compren, salgan en el inventario»; «se usan desde el inventario, con un botón de
  // usar»; «al activar se consumen y desaparecen apenas se cumple el efecto»). La Campana ya usada sale con «activo»; el
  // Omamori y el Cupcake esperan a «Usar» (el Cupcake pide a quién). Cada uno ocupa un espacio.
  await p.evaluate(() => { window.__DRP.solo.push(
    { id: 903, comodin: 3, nombre: 'Campana de cocina', icono: '🛎️', efecto: 'x3_proxima', texto: 'Triplica los tokens de la próxima misión que cumplas (×3 es el tope, aunque tengas otro potenciador que duplica)',
      dias: 1, sin_fin: true, empieza: false, ocupa: false, fuera: false, espera: false, elige: null },
    { id: 904, comodin: 19, nombre: 'Omamori de la suerte', icono: '🧿', efecto: 'ficha_dorada', texto: 'Si pierdes tu próxima jugada, te devuelve el token',
      dias: 1, sin_fin: true, empieza: false, ocupa: false, fuera: true, espera: true, elige: null },
    { id: 905, comodin: 22, nombre: 'Cupcake para una amiga', icono: '🧁', efecto: 'regalo', texto: 'Le regalas 3 tokens a otra maid',
      dias: 1, sin_fin: true, empieza: false, ocupa: false, fuera: true, espera: true, elige: 'companera' }); });
  await p.evaluate(() => shibuPoll(false)); await p.waitForTimeout(500);
  await perfil(p); await seccion(p, "mochila");
  const camp = await p.evaluate(() => { const r = document.querySelector('#perfilBody .drp-ranura.solo[data-desp="903"]'), c = document.querySelector("#perfilBody .drp-cap");
    return r ? { activo: (r.querySelector(".dr-activo") || {}).textContent || "", label: r.getAttribute("aria-label"), cap: c ? c.textContent : "" } : null; });
  ok(!!camp && /activo/i.test(camp.activo) && /Campana de cocina, activo/.test(camp.label) && /próxima misión/.test(camp.label),
    "d7b: la Campana de cocina (ya usada) sale en la mochila con «activo» (" + JSON.stringify(camp) + ")");
  await foto(p, "07b-mochila-campana");
  await p.click('#perfilBody .drp-ranura.solo[data-desp="903"]'); await p.waitForTimeout(250);
  const campDet = await p.textContent("#perfilBody .drp-det.obj");
  ok(/Triplica los tokens de la próxima misión/.test(campDet) && /Activo/.test(campDet) && /En tu próxima misión\. Desaparece apenas hace efecto\./.test(campDet)
    && !/Vender|Poner en su espacio|Guardar en la mochila|Usar/.test(campDet),
    "d7b: al tocarla dice qué hace, que está activa y cuándo hace efecto, sin botones (" + campDet.replace(/\s+/g, " ").slice(0, 160) + ")");
  await foto(p, "07c-campana-detalle");
  await seccion(p, "hoy");
  ok(!(await p.locator("#perfilBody .hub-com:not(.hub-retos)").count()) && !/Tus potenciadores/.test(await p.textContent("#perfilBody")),
    "d7b: «Hoy» ya no lista los potenciadores: solo las misiones");
  await foto(p, "07d-hoy-solo-misiones");
  // ---- d7c «Usar»: el Omamori se activa; el Cupcake pide a quién y se gasta
  await seccion(p, "mochila");
  const u0 = await p.evaluate(() => { const o = document.querySelector('#perfilBody .drp-ranura.solo[data-desp="904"]'), c = document.querySelector("#perfilBody .drp-cap");
    return { omamori: !!o && !o.querySelector(".dr-activo"), label: o ? o.getAttribute("aria-label") : "", cap: c ? c.textContent : "" }; });
  ok(u0.omamori && /sin usar: tócalo para usarlo/.test(u0.label) && /20 de 24 espacios/.test(u0.cap),
    "d7c: el Omamori sin usar está en la mochila sin «activo» y los 3 de un solo uso ocupan su espacio (" + JSON.stringify(u0) + ")");
  await p.click('#perfilBody .drp-ranura.solo[data-desp="904"]'); await p.waitForTimeout(250);
  const u1 = await p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det.obj"), b = d && d.querySelector("[data-dusoesp]");
    return { txt: d ? d.textContent.replace(/\s+/g, " ") : "", usar: !!b && !b.disabled }; });
  ok(u1.usar && /Si pierdes tu próxima jugada, te devuelve el token\./.test(u1.txt) && /Al usarlo queda activo y desaparece apenas hace efecto\./.test(u1.txt) && !/Activo/.test(u1.txt),
    "d7c: al tocarlo dice qué hace, qué pasa al usarlo y tiene «Usar» (" + u1.txt.slice(0, 160) + ")");
  await foto(p, "07e-omamori-usar");
  await p.click("#perfilBody [data-dusoesp]"); await p.waitForTimeout(900);
  const u2 = await p.evaluate(() => { const o = document.querySelector('#perfilBody .drp-ranura.solo[data-desp="904"]'); return { usos: window.__DRP.usos, activo: !!o && !!o.querySelector(".dr-activo") }; });
  ok(u2.usos.length === 1 && u2.usos[0].id === 904 && JSON.stringify(u2.usos[0].datos) === "{}" && u2.activo,
    "d7c: «Usar» lo activa en la base y queda con «activo» en la mochila (" + JSON.stringify(u2) + ")");
  await p.click('#perfilBody .drp-ranura.solo[data-desp="905"]'); await p.waitForTimeout(250);
  const u3 = await p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det.obj"), b = d && d.querySelector("[data-dusoesp]");
    return { txt: d ? d.textContent.replace(/\s+/g, " ") : "", ops: [...d.querySelectorAll("[data-dusop]")].map((x) => x.textContent).join(","), usar: !!b && !b.disabled }; });
  ok(/¿A quién le regalas\?/.test(u3.txt) && u3.ops === "Nami,Luz" && !u3.usar && /Al usarlo hace efecto en el momento\./.test(u3.txt),
    "d7c: el Cupcake pide a quién (Nami o Luz) y «Usar» espera a que elija (" + JSON.stringify(u3) + ")");
  await p.click('#perfilBody [data-dusop="para"][data-v="2"]'); await p.waitForTimeout(250);
  ok(await p.evaluate(() => { const b = document.querySelector("#perfilBody [data-dusoesp]"), n = document.querySelector('#perfilBody [data-dusop][data-v="2"]');
      return !!b && !b.disabled && n.getAttribute("aria-pressed") === "true"; }), "d7c: al elegir a Nami, «Usar» se enciende");
  await foto(p, "07f-cupcake-elige");
  await p.click("#perfilBody [data-dusoesp]"); await p.waitForTimeout(900);
  const u4 = await p.evaluate(() => ({ usos: window.__DRP.usos, queda: !!document.querySelector('#perfilBody .drp-ranura.solo[data-desp="905"]'),
    cap: (document.querySelector("#perfilBody .drp-cap") || {}).textContent || "" }));
  ok(u4.usos.length === 2 && u4.usos[1].id === 905 && u4.usos[1].datos.para === 2 && !u4.queda && /19 de 24 espacios/.test(u4.cap),
    "d7c: usado, el Cupcake le regala a Nami y sale de la mochila: queda un espacio más (" + JSON.stringify(u4) + ")");
  await p.evaluate(() => { window.__DRP.solo.length = 0; return shibuPoll(false); }); await p.waitForTimeout(400);
  await p.evaluate(() => { if (document.getElementById("perfilDlg").open) document.getElementById("perfilDlg").close(); });

  // ---- d8 La lista de la mesa (se abre al tocar la barra de botín: pos-barra.js, probado en barra-botin.js) y el «?»
  await p.click("#tablesView [data-table]");
  await p.waitForSelector("#orderView:not(.hidden)", { timeout: 8000 }); await p.waitForTimeout(400);
  const vis = await p.isVisible("#drpTablaBtn");
  ok(vis && (await p.textContent("#drpTablaBtn")).trim() === "?" && !(await p.$("#drpListaBtn")) && !(await p.$("#pasar")),
    "en la comanda sale solo el «?» (reemplaza a «🎁 Botín»; «Pasar» tampoco está)");
  if (vis) {
    await p.evaluate(() => drpListaAbre(cur.order)); await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(600);
    const li = await p.textContent("#drpDlg");
    ok(/Botín de la mesa/.test(li) && /25 %de botín al cobrar/.test(li) && /18 puntos y 7 % de tus potenciadores/.test(li) && /Hokage\+5/.test(li) && /Ramen de la casa ×2\+6/.test(li)
      && /\+7 % · Gato de la suerte/.test(li) && /Lo que puede salir en cada botín/.test(li) && /Ramen/.test(li) && /Postres y bebidas/.test(li) && /Azúcar/.test(li)
      && /Caldo eterno/.test(li) && /Legendario\s*1 de cada 200/.test(li) && /Raro\s*1 de cada 100/.test(li) && /Común\s*70 %/.test(li)
      && /Cada punto es 1 % de botín/.test(li) && !/tirada/.test(li),
      "la lista: 25 % de botín (18 puntos de sus platos, uno por uno, y +7 % del Gato), la tabla de lo que puede salir (una columna por rareza con cuántas veces sale, «1 de cada 200» el legendario; Tokio y postres juntos) y cómo se cuentan los puntos (" + li.slice(0, 160) + "…)");
    // Edgar, 14/12: también lo demás que puede salir, con su dibujo: cada pack con lo suyo, la página y las 3 fichas de póker
    const otros = await p.evaluate(() => { const o = document.querySelector("#drpDlg .drp-otros");
      return o ? { txt: o.textContent.replace(/\s+/g, " "), imgs: [...o.querySelectorAll("img")].map((i) => i.getAttribute("src").replace(/^.*\//, "")) } : null; });
    ok(otros && /Packs/.test(otros.txt) && /Tokio1 de cada 22/.test(otros.txt) && /Chef1 de cada 333/.test(otros.txt) && /Special1 de cada 667/.test(otros.txt)
       && /Idol1 de cada 2\.000/.test(otros.txt) && /Receta/.test(otros.txt) && /Página1 de cada 67/.test(otros.txt) && /Fichas · 15 % en cada mesa/.test(otros.txt)
       && /Ruleta/.test(otros.txt) && /Blackjack/.test(otros.txt) && /Tragamonedas/.test(otros.txt) && /Tokens1 a 510 %/.test(otros.txt)
       && ["pack-tokio.png", "pack-chef.png", "pack-special.png", "pack-idol.png", "ing-pagina.png", "token.svg", "ficha-roja.png", "ficha-negra.png", "ficha-amarilla.png"].every((x) => otros.imgs.includes(x)),
      "debajo de la tabla, todo lo demás que puede salir con su dibujo: 4 packs (cada uno con lo suyo), la página, los tokens directos (de 1 a 5, 10 %) y las 3 fichas de póker con su juego (" + JSON.stringify(otros) + ")");
    const bar = await p.evaluate(() => { const i = document.querySelector("#drpDlg .dbt-barra i"); return i ? i.style.width : ""; });
    ok(bar === "25%", "la barra llega a 25 % (" + bar + ")");
    await foto(p, "10-lista");
    // Parte 7: el plato cuya receta está en el libro de quien abrió la mesa dice su nivel y suma más (las Gyozas en nivel 2: 2,4)
    await p.evaluate(() => { document.getElementById("drpDlg").close(); window.__DRP.listaNivel = true; });
    await p.evaluate(() => drpListaAbre(cur.order)); await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(600);
    const ln = await p.evaluate(() => ({ t: document.getElementById("drpDlg").textContent, nv: [...document.querySelectorAll("#drpDlg .dbt-nv")].map((x) => x.textContent).join(",") }));
    ok(/Gyozas Nv 2\+2,4/.test(ln.t) && ln.nv === "Nv 2" && /18,4 puntos y 7 % de tus potenciadores/.test(ln.t) && /25,4 %de botín al cobrar/.test(ln.t)
      && /suma 10 % más de sus puntos por cada nivel \(Nv\)/.test(ln.t),
      "Parte 7: en la lista de la mesa, las Gyozas con su receta en nivel 2 dicen «Nv 2» y suman 2,4; los puntos van con coma (18,4) (" + ln.nv + ")");
    await foto(p, "10b-lista-niveles");
    await p.evaluate(() => { window.__DRP.listaNivel = false; document.getElementById("drpDlg").close(); });
    // ---- d8b El «?» (Edgar, 15/12, en el lugar de «Pasar»): solo la tabla de lo que puede salir, sin el % de botín de la mesa
    await p.click("#drpTablaBtn"); await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(600);
    const ta = await p.evaluate(() => { const d = document.getElementById("drpDlg");
      return { t: d.textContent.replace(/\s+/g, " "), h2: d.querySelector("h2").textContent, tabla: !!d.querySelector(".drp-tabla"), otros: !!d.querySelector(".drp-otros"),
        chance: !!d.querySelector(".dbt-chance, .dbt-barra, .dbt-platos, .dbt-como-btn"), cerrar: [...d.querySelectorAll(".dd-bot button")].map((b) => b.textContent).join(","),
        filas: [...d.querySelectorAll(".drp-tabla tbody th")].map((x) => x.textContent).join(",") }; });
    ok(ta.h2 === "Lo que puede salir en cada botín" && ta.tabla && ta.otros && !ta.chance && ta.cerrar === "Cerrar" && ta.filas === "Ramen,Postres y bebidas"
       && /Legendario\s*1 de cada 200/.test(ta.t) && /Común\s*70 %/.test(ta.t) && /Caldo eterno/.test(ta.t) && /Fichas · 15 % en cada mesa/.test(ta.t)
       && !/de botín al cobrar/.test(ta.t) && !/puntos/.test(ta.t) && !/Gato de la suerte/.test(ta.t),
      "d8b: el «?» abre solo la tabla de lo que puede salir (rarezas, Ramen y Postres y bebidas, packs, página, tokens y fichas), sin el % de botín de la mesa ni sus platos (" + ta.t.slice(0, 140) + "…)");
    await foto(p, "10c-tabla");
    await p.evaluate(() => document.getElementById("drpDlg").close());
  }
  ok(p.err.length === 0, "sin errores de JavaScript" + (p.err.length ? ": " + p.err.join(" | ") : ""));

  // ---- La tablet de pie (Parte 3, Edgar 12/12: «el libro ya no se divide al girar la pantalla»): sigue abierto, las dos
  // páginas lado a lado y sin salirse de la pantalla
  const tp = await abrir(601, 962);
  await perfil(tp); await seccion(tp, "libro");
  const pie = await tp.evaluate(() => {
    const hs = [...document.querySelectorAll("#perfilBody .db-abierto > .db-hoja")].map((x) => x.getBoundingClientRect()), l = document.querySelector("#perfilBody .db-libro").getBoundingClientRect();
    return { lado: hs.length === 2 && Math.abs(hs[0].top - hs[1].top) < 2 && hs[1].left > hs[0].right - 2, dentro: l.left >= 0 && l.right <= window.innerWidth, ancho: Math.round(l.width),
             sale: document.documentElement.scrollWidth > window.innerWidth + 1 };
  });
  ok(pie.lado && pie.dentro && !pie.sale && pie.ancho >= 540, "con la tablet de pie el libro sigue abierto: dos páginas lado a lado, sin salirse (" + JSON.stringify(pie) + ")");
  await foto(tp, "13-tablet-de-pie-libro");
  await tp.click('#perfilBody .db-esq[data-dlibro="next"]'); await tp.waitForTimeout(150);
  ok(await tp.evaluate(() => !!document.querySelector("#perfilBody .db-vuelta")), "y la hoja se da vuelta como en horizontal");
  ok(tp.err.length === 0, "con la tablet de pie, sin errores de JavaScript" + (tp.err.length ? ": " + tp.err.join(" | ") : ""));

  // ---- La Fire acostada (962 × 601): la mochila con los dibujos más grandes cabe a lo ancho y sin la venta de la semana
  const fa = await abrir(962, 601);
  await perfil(fa); await seccion(fa, "mochila");
  const mf = await fa.evaluate(() => {
    const rs = [...document.querySelectorAll("#perfilBody .drp-ranuras > .drp-ranura[data-dclave]")], g = document.querySelector("#perfilBody .drp-ranuras");
    const cols = getComputedStyle(g).gridTemplateColumns.split(" ").length;
    return { ancho: rs.length ? Math.round(rs[0].getBoundingClientRect().width) : 0, cols: cols, sale: document.documentElement.scrollWidth > window.innerWidth + 1,
      extras: /Más espacios|Vendiste/.test(document.getElementById("perfilBody").textContent) };
  });
  ok(mf.ancho >= 66 && !mf.sale && !mf.extras, "en la Fire acostada los espacios son más grandes y nada se sale (" + mf.ancho + " px, " + mf.cols + " columnas)");
  await foto(fa, "01c-fire-mochila");
  await fa.click('#perfilBody .drp-ranuras > .drp-ranura[data-dclave]'); await fa.waitForTimeout(250);
  await foto(fa, "01d-fire-mochila-carta");
  ok(fa.err.length === 0, "en la Fire acostada, sin errores de JavaScript" + (fa.err.length ? ": " + fa.err.join(" | ") : ""));

  // ---- El teléfono de pie: la mochila y la expendedora caben
  const t = await abrir(390, 844);
  await perfil(t); await seccion(t, "mochila");
  const sale = await t.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok(!sale, "en el teléfono la mochila no se sale de la pantalla");
  await foto(t, "11-telefono-mochila");
  await seccion(t, "tienda"); await t.waitForTimeout(500);
  await foto(t, "12-telefono-expendedora");
  ok(t.err.length === 0, "en el teléfono, sin errores de JavaScript" + (t.err.length ? ": " + t.err.join(" | ") : ""));

  await b.close(); srv.close();
  console.log(fallos ? fallos + " FALLARON" : "TODAS LAS PRUEBAS DE DROPS EN LA TABLET PASARON");
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.log("FALLÓ: " + e.message); process.exit(1); });
