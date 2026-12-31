#!/usr/bin/env node
// Copia de respaldo de la carta pública: data/carta-respaldo.json (auditoría del 31/12).
//
// La carta (index.html) la muestra cuando el servidor no contesta y el teléfono no tiene su propia copia: los platos, las
// categorías y los precios, como referencia, con un aviso y sin poder enviar pedidos. Se publica junto con la página.
// Solo lleva lo público de la carta (lo mismo que ya muestra index.html): nada de clientes ni del personal, ni lo del día
// (tasa, promociones, agotados: en la copia todos los platos salen disponibles y la maid confirma el pedido).
//
//   node scripts/carta-respaldo.js --sql             imprime la consulta (solo lectura) que trae la carta de la base
//   node scripts/carta-respaldo.js resultado.json    escribe data/carta-respaldo.json con el resultado de esa consulta
//   (consulta) | node scripts/carta-respaldo.js -    lo mismo, leyendo el resultado de la entrada
//   node scripts/carta-respaldo.js --check           revisa que data/carta-respaldo.json esté bien formada (lo corre GitHub)
//
// Ponerla al día (cuando cambian platos o precios): Supabase → SQL Editor → pega lo que imprime --sql → Run → exporta o copia
// el resultado (una fila, columna «carta») a un archivo y pásalo como resultado.json. Después se sube como cualquier cambio.
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const ARCHIVO = path.join(ROOT, "data/carta-respaldo.json");
const NOTA = "Copia de respaldo de la carta pública (platos, categorías y precios de referencia). La genera scripts/carta-respaldo.js: no editar a mano.";
const VIEJA_DIAS = 90;   // con más días, --check avisa (sin fallar) que conviene ponerla al día

const SQL = `-- Carta pública para data/carta-respaldo.json (solo lectura): lo mismo que muestra la carta, sin los productos «solo-caja»
select json_build_object(
  'categories', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'subtitle', coalesce(c.subtitle, ''),
      'position', c.position) order by c.position, c.id), '[]'::json) from public.categories c),
  'dishes', (select coalesce(json_agg(json_build_object('id', d.id, 'category_id', d.category_id, 'name', d.name,
      'subtitle', coalesce(d.subtitle, ''), 'description', coalesce(d.description, ''), 'price', d.price,
      'variants', coalesce(d.variants, '[]'::jsonb), 'options', coalesce(d.options, '{}'), 'tags', coalesce(d.tags, '{}'),
      'photo_url', d.photo_url, 'position', d.position) order by d.category_id, d.position, d.id), '[]'::json)
    from public.dishes d where not ('solo-caja' = any(coalesce(d.tags, '{}'))))
) as carta;`;

const CLAVES_CAT = ["id", "name", "subtitle", "position"];
const CLAVES_PLATO = ["id", "category_id", "name", "subtitle", "description", "price", "variants", "options", "tags", "photo_url", "available", "position"];
const orden = (a, b) => (a.position - b.position) || (a.id - b.id);
const textos = (a) => (Array.isArray(a) ? a : []).map((t) => String(t)).filter((t) => t.trim());

// El resultado de la consulta tal como sale del editor SQL o de la API: [{carta: {...}}], {carta: {...}} o la carta misma
// (y «carta» puede venir como texto)
function leerCarta(entrada) {
  let x = JSON.parse(entrada);
  if (Array.isArray(x)) x = x[0];
  if (x && x.carta !== undefined) x = x.carta;
  if (typeof x === "string") x = JSON.parse(x);
  if (!x || !Array.isArray(x.categories) || !Array.isArray(x.dishes)) throw new Error("el resultado no trae «categories» y «dishes»: ¿es el de la consulta de --sql?");
  return x;
}

function armar(carta, generada) {
  const platos = carta.dishes.filter((d) => textos(d.tags).indexOf("solo-caja") < 0).map((d) => ({
    id: Number(d.id), category_id: Number(d.category_id), name: String(d.name || "").trim(), subtitle: String(d.subtitle || ""),
    description: String(d.description || ""), price: Number(d.price) || 0,
    variants: (Array.isArray(d.variants) ? d.variants : []).map((v) => ({ label: String(v.label || ""), price: Number(v.price) || 0 })),
    options: textos(d.options), tags: textos(d.tags), photo_url: d.photo_url ? String(d.photo_url) : null,
    available: true, position: Number(d.position) || 0,
  })).sort((a, b) => (a.category_id - b.category_id) || orden(a, b));
  // Las categorías sin platos públicos no salen (como en la carta en vivo)
  const cats = carta.categories.map((c) => ({ id: Number(c.id), name: String(c.name || "").trim(), subtitle: String(c.subtitle || ""), position: Number(c.position) || 0 }))
    .filter((c) => platos.some((d) => d.category_id === c.id)).sort(orden);
  return { generada, nota: NOTA, categories: cats, dishes: platos };
}

// Devuelve la lista de problemas (vacía = bien formada)
function revisar(c) {
  const mal = [];
  const exactas = (o, claves, que) => {
    if (!o || typeof o !== "object" || Array.isArray(o)) { mal.push(que + ": no es un objeto"); return false; }
    const sobra = Object.keys(o).filter((k) => claves.indexOf(k) < 0), falta = claves.filter((k) => !(k in o));
    if (sobra.length) mal.push(que + ": tiene campos que no van en la carta pública (" + sobra.join(", ") + ")");
    if (falta.length) mal.push(que + ": le falta " + falta.join(", "));
    return !sobra.length && !falta.length;
  };
  const entero = (n) => Number.isInteger(n) && n > 0;
  const precio = (n) => typeof n === "number" && isFinite(n) && n >= 0 && n < 100000;
  const lista = (a) => Array.isArray(a) && a.every((t) => typeof t === "string" && t.trim() && t.length <= 60);
  if (!exactas(c, ["generada", "nota", "categories", "dishes"], "el archivo")) return mal;
  const t = Date.parse(c.generada);
  if (typeof c.generada !== "string" || !isFinite(t)) mal.push("«generada» no es una fecha");
  else if (t > Date.now() + 864e5) mal.push("«generada» es una fecha futura");
  if (!Array.isArray(c.categories) || !c.categories.length) mal.push("no hay categorías");
  if (!Array.isArray(c.dishes) || !c.dishes.length) mal.push("no hay platos");
  if (mal.length) return mal;
  const cats = new Set();
  c.categories.forEach((k, i) => {
    const que = "categoría " + (k && k.name ? "«" + k.name + "»" : "#" + i);
    if (!exactas(k, CLAVES_CAT, que)) return;
    if (!entero(k.id) || cats.has(k.id)) mal.push(que + ": id repetido o no válido");
    if (typeof k.name !== "string" || !k.name.trim() || k.name.length > 80) mal.push(que + ": sin nombre");
    if (typeof k.subtitle !== "string" || !Number.isFinite(k.position)) mal.push(que + ": subtítulo o posición no válidos");
    cats.add(k.id);
  });
  const ids = new Set(), usadas = new Set();
  c.dishes.forEach((d, i) => {
    const que = "plato " + (d && d.name ? "«" + d.name + "»" : "#" + i);
    if (!exactas(d, CLAVES_PLATO, que)) return;
    if (!entero(d.id) || ids.has(d.id)) mal.push(que + ": id repetido o no válido");
    ids.add(d.id);
    if (!cats.has(d.category_id)) mal.push(que + ": su categoría no está en la copia");
    usadas.add(d.category_id);
    if (typeof d.name !== "string" || !d.name.trim() || d.name.length > 80) mal.push(que + ": sin nombre");
    if (typeof d.subtitle !== "string" || typeof d.description !== "string" || d.description.length > 600) mal.push(que + ": subtítulo o descripción no válidos");
    if (!precio(d.price)) mal.push(que + ": precio no válido");
    if (!Array.isArray(d.variants) || !d.variants.every((v) => exactas(v, ["label", "price"], que + ", tamaño") && typeof v.label === "string" && v.label.trim() && precio(v.price))) mal.push(que + ": tamaños no válidos");
    if (!lista(d.options) || !lista(d.tags)) mal.push(que + ": opciones o etiquetas no válidas");
    if (d.tags.indexOf("solo-caja") >= 0) mal.push(que + ": es «solo-caja», no va en la carta");
    if (d.available !== true) mal.push(que + ": en la copia todos los platos van disponibles");
    if (!Number.isFinite(d.position)) mal.push(que + ": posición no válida");
    if (d.photo_url !== null) {
      if (typeof d.photo_url !== "string" || !(/^https:\/\/[^\s"'<>]+$/.test(d.photo_url) || /^assets\/[\w.\-/]+$/.test(d.photo_url))) mal.push(que + ": foto no válida");
      else if (/^assets\//.test(d.photo_url) && !fs.existsSync(path.join(ROOT, d.photo_url))) mal.push(que + ": falta la foto " + d.photo_url);
    }
  });
  c.categories.forEach((k) => { if (k && !usadas.has(k.id)) mal.push("categoría «" + k.name + "»: sin platos"); });
  return mal;
}

function main() {
  const arg = process.argv[2];
  if (arg === "--sql") { console.log(SQL); return; }
  if (arg === "--check") {
    if (!fs.existsSync(ARCHIVO)) { console.error("Falta data/carta-respaldo.json (node scripts/carta-respaldo.js resultado.json)"); process.exit(1); }
    let c;
    try { c = JSON.parse(fs.readFileSync(ARCHIVO, "utf8")); } catch (e) { console.error("data/carta-respaldo.json no es JSON válido: " + e.message); process.exit(1); }
    const mal = revisar(c);
    if (mal.length) { console.error("data/carta-respaldo.json tiene problemas:\n- " + mal.join("\n- ")); process.exit(1); }
    const dias = Math.floor((Date.now() - Date.parse(c.generada)) / 864e5);
    console.log("data/carta-respaldo.json bien formada: " + c.categories.length + " categorías, " + c.dishes.length + " platos (del " + c.generada.slice(0, 10) + ")");
    if (dias > VIEJA_DIAS) console.log("aviso: la copia tiene " + dias + " días; si cambiaron platos o precios, vuelve a generarla (node scripts/carta-respaldo.js --sql)");
    return;
  }
  if (!arg) { console.error("Uso: node scripts/carta-respaldo.js --sql | resultado.json | - | --check"); process.exit(1); }
  const entrada = arg === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(arg, "utf8");
  const c = armar(leerCarta(entrada), new Date().toISOString().replace(/\.\d+Z$/, "Z"));
  const mal = revisar(c);
  if (mal.length) { console.error("La carta que llegó tiene problemas (no se escribió nada):\n- " + mal.join("\n- ")); process.exit(1); }
  fs.writeFileSync(ARCHIVO, JSON.stringify(c, null, 1) + "\n");
  console.log("data/carta-respaldo.json: " + c.categories.length + " categorías, " + c.dishes.length + " platos");
}

if (require.main === module) main();
module.exports = { SQL, leerCarta, armar, revisar };
