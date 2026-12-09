// Pruebas de la función factura sin red: Claude y Supabase simulados.
// Ejecutar:  deno test -A supabase/functions/tests/factura_test.ts
import Anthropic from "npm:@anthropic-ai/sdk@1.3.0";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.118.0";
import { type Catalogo, clienteDb, ESQUEMA, esServicio, handler, instrucciones, leerFactura, MODEL, tipoImagen } from "../factura/index.ts";

function assert(cond: unknown, msg: string) { if (!cond) throw new Error(msg); }
function eq(a: unknown, b: unknown, msg: string) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); }
type Row = Record<string, unknown>;

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5]);
const FOTO = "2026-12/0123456789abcdef0123456789abcdef.jpg";
const CAT: Catalogo = {
  insumos: [{ id: 158, nombre: "Wakame", unidad: "kg", paquete: 1 }, { id: 132, nombre: "Envase bambú gr", unidad: "unidad", paquete: 1 }],
  alias: [{ proveedor: "Distribuidora Prueba", rif: "J123456789", texto: "ENVASE BAMBU PAQ X 50", insumo_id: 132, factor: 50, unidad: "PAQ" }],
};
const LEIDA = {
  es_factura: true, proveedor: "Distribuidora Prueba, C.A.", rif: "J-12345678-9", numero: "000123", fecha: "2026-12-05", moneda: "Bs",
  tasa: null, subtotal: 9500, descuento: 0, iva: 1520, igtf: 0, total: 11020, dudas: "",
  lineas: [
    { texto: "WAKAME SECO 1KG", cantidad: 2, unidad: "KG", precio: 1900, iva_pct: 16, total: 3800, insumo_id: 158, factor: 1 },
    { texto: "ENVASE BAMBU PAQ X 50", cantidad: 1, unidad: "PAQ", precio: 5700, iva_pct: 16, total: 5700, insumo_id: 132, factor: 50 },
  ],
};

// ---------------------------------------------------------------- Claude simulado
function fakeAnthropic(respuesta: Row) {
  const pedidos: { body: Row; headers: Headers }[] = [];
  const fetchFn = async (_url: string | URL | Request, init?: RequestInit) => {
    pedidos.push({ body: JSON.parse(String(init!.body)), headers: new Headers(init!.headers) });
    return new Response(JSON.stringify({
      id: "msg_1", type: "message", role: "assistant", model: MODEL, stop_sequence: null, stop_details: null,
      usage: { input_tokens: 1800, output_tokens: 900, cache_read_input_tokens: 5000, cache_creation_input_tokens: 0 }, ...respuesta,
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  return { client: new Anthropic({ apiKey: "test", fetch: fetchFn as typeof fetch, maxRetries: 0 }), pedidos };
}
const textoJson = (x: unknown) => ({ stop_reason: "end_turn", content: [{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text: JSON.stringify(x) }] });

// ---------------------------------------------------------------- Supabase simulado (la sesión de quien llama)
function fakeDb(o: { permiso?: boolean; foto?: Uint8Array | null; guardar?: { data?: unknown; error?: { message: string } | null } } = {}) {
  const rpcs: { fn: string; args: Row }[] = [];
  const db = {
    rpcs,
    rpc(fn: string, args: Row = {}) {
      rpcs.push({ fn, args });
      if (fn === "inv_catalogo_ia") return Promise.resolve(o.permiso === false ? { data: null, error: { message: "Sin permiso" } } : { data: CAT, error: null });
      if (fn === "inv_compra_leida") return Promise.resolve({ data: o.guardar?.data ?? 41, error: o.guardar?.error ?? null });
      return Promise.resolve({ data: null, error: { message: "no simulada: " + fn } });
    },
    storage: { from: (b: string) => ({ download: (p: string) => Promise.resolve(b === "facturas" && p === FOTO && o.foto !== null ? { data: new Blob([new Uint8Array(o.foto ?? JPG)]), error: null } : { data: null, error: { message: "Object not found" } }) }) },
  };
  return db;
}
const pedir = (body: unknown, method = "POST") => new Request("http://x/factura", { method, body: method === "POST" ? JSON.stringify(body) : undefined, headers: { Authorization: "Bearer usuario" } });

// ---------------------------------------------------------------- Pruebas
Deno.test("el formato pedido es estricto: cada objeto sin campos extra y con todo requerido", () => {
  const revisar = (s: Row, donde: string) => {
    if (s.type === "object") {
      eq(s.additionalProperties, false, `${donde}: additionalProperties`);
      eq([...(s.required as string[])].sort(), Object.keys(s.properties as Row).sort(), `${donde}: required = todas las propiedades`);
      for (const [k, v] of Object.entries(s.properties as Row)) revisar(v as Row, `${donde}.${k}`);
    }
    if (s.type === "array") revisar(s.items as Row, `${donde}[]`);
  };
  revisar(ESQUEMA as unknown as Row, "factura");
});

Deno.test("las instrucciones llevan el catálogo y lo aprendido de cada proveedor", () => {
  const t = instrucciones(CAT);
  assert(t.includes("158 · Wakame · kg · 1") && t.includes("132 · Envase bambú gr · unidad · 1"), "catálogo");
  assert(t.includes("Distribuidora Prueba (J123456789) · ENVASE BAMBU PAQ X 50 → 132 · 50"), "alias");
  assert(instrucciones({ insumos: [], alias: [] }).includes("(todavía nada)"), "sin alias");
  eq(instrucciones(CAT), instrucciones(CAT), "siempre el mismo texto (caché)");
});

Deno.test("reconoce JPG, PNG y WebP por sus primeros bytes", () => {
  eq(tipoImagen(JPG), "image/jpeg", "jpg");
  eq(tipoImagen(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), "image/png", "png");
  eq(tipoImagen(new TextEncoder().encode("RIFF1234WEBPVP8 ")), "image/webp", "webp");
  eq(tipoImagen(new TextEncoder().encode("%PDF-1.7 hola")), null, "un PDF no");
});

Deno.test("leerFactura: Sonnet 5.5 con formato fijo, respaldo por defecto, caché e imagen en base64", async () => {
  const { client, pedidos } = fakeAnthropic(textoJson(LEIDA));
  const r = await leerFactura(client, JPG, CAT);
  eq(r.leida.lineas.length, 2, "dos líneas");
  eq(r.leida.numero, "000123", "número");
  eq(r.uso, { entrada: 1800, salida: 900, cache_leida: 5000, cache_escrita: 0 }, "uso");
  eq(r.fallback, false, "sin respaldo");
  const b = pedidos[0].body as Row & { output_config: Row & { format: Row }; system: Row[]; messages: { content: Row[] }[] };
  eq(b.model, "claude-sonnet-5-5", "modelo");
  eq(b.fallbacks, "default", "respaldo del servidor");
  assert((pedidos[0].headers.get("anthropic-beta") ?? "").includes("server-side-fallback-2026-07-01"), "beta del respaldo");
  eq(b.output_config.effort, "medium", "esfuerzo");
  eq(b.output_config.format.type, "json_schema", "formato fijo");
  eq(b.system[0].cache_control, { type: "ephemeral" }, "instrucciones en caché");
  assert(!("tool_choice" in b) && !("thinking" in b), "sin forzar herramientas ni apagar el razonamiento (Sonnet 5.5 no lo acepta)");
  const img = b.messages[0].content[0] as { type: string; source: Row };
  eq(img.type, "image", "la foto va primero");
  eq(img.source, { type: "base64", media_type: "image/jpeg", data: btoa(String.fromCharCode(...JPG)) }, "foto en base64");
});

Deno.test("leerFactura: si la IA declina o se corta, lo dice; con respaldo, avisa", async () => {
  let f = fakeAnthropic({ stop_reason: "refusal", stop_details: { type: "refusal", category: "general_harms", explanation: "" }, content: [] });
  let msg = ""; try { await leerFactura(f.client, JPG, CAT); } catch (e) { msg = (e as Error).message; }
  assert(msg.includes("no quiso leer"), "declinó: " + msg);
  f = fakeAnthropic({ stop_reason: "max_tokens", content: [{ type: "text", text: "{\"es_fac" }] });
  msg = ""; try { await leerFactura(f.client, JPG, CAT); } catch (e) { msg = (e as Error).message; }
  assert(msg.includes("demasiado larga"), "cortada: " + msg);
  f = fakeAnthropic({ stop_reason: "end_turn", content: [{ type: "text", text: "no es json" }] });
  msg = ""; try { await leerFactura(f.client, JPG, CAT); } catch (e) { msg = (e as Error).message; }
  assert(msg.includes("no se entiende"), "texto suelto: " + msg);
  msg = ""; try { await leerFactura(f.client, new TextEncoder().encode("%PDF-1.7"), CAT); } catch (e) { msg = (e as Error).message; }
  assert(msg.includes("no es una foto"), "un PDF: " + msg);
  f = fakeAnthropic({ stop_reason: "end_turn", model: "claude-sonnet-5", content: [{ type: "fallback", from: { model: MODEL }, to: { model: "claude-sonnet-5" } }, { type: "text", text: JSON.stringify(LEIDA) }] });
  const r = await leerFactura(f.client, JPG, CAT);
  assert(r.fallback && r.modelo === "claude-sonnet-5", "respaldo");
});

Deno.test("handler: solo POST con una foto válida y con permiso", async () => {
  const db = fakeDb();
  eq((await handler(new Request("http://x", { method: "OPTIONS" }), {}, { db: db as unknown as SupabaseClient })).status, 200, "OPTIONS");
  eq((await handler(pedir(null, "GET"), {}, { db: db as unknown as SupabaseClient })).status, 405, "GET");
  eq((await handler(pedir({ foto: "../otra/cosa.png" }), {}, { db: db as unknown as SupabaseClient })).status, 400, "ruta mala");
  const sin = fakeDb({ permiso: false });
  const r = await handler(pedir({ foto: FOTO }), {}, { db: sin as unknown as SupabaseClient });
  eq(r.status, 403, "sin permiso");
  eq(sin.rpcs.map((x) => x.fn), ["inv_catalogo_ia"], "sin permiso no baja la foto ni llama a la IA");
  eq((await handler(pedir({ foto: FOTO }), {}, { db: fakeDb({ foto: null }) as unknown as SupabaseClient })).status, 404, "foto que no está");
});

Deno.test("handler: lee la factura y guarda el borrador con lo que leyó", async () => {
  const db = fakeDb();
  const { client } = fakeAnthropic(textoJson(LEIDA));
  const r = await handler(pedir({ foto: FOTO }), {}, { db: db as unknown as SupabaseClient, anthropic: client });
  eq(r.status, 200, "ok");
  const j = await r.json();
  eq([j.id, j.lineas, j.modelo, j.respaldo], [41, 2, MODEL, false], "respuesta");
  const g = db.rpcs.find((x) => x.fn === "inv_compra_leida")!;
  eq(g.args.p_foto, FOTO, "la foto");
  eq((g.args.p_leida as Row).numero, "000123", "lo leído va tal cual a la base");
});

Deno.test("handler: si no es una factura no guarda nada; si la base rechaza, lo dice", async () => {
  let db = fakeDb();
  let f = fakeAnthropic(textoJson({ ...LEIDA, es_factura: false, lineas: [], dudas: "Es una foto de un plato" }));
  let r = await handler(pedir({ foto: FOTO }), {}, { db: db as unknown as SupabaseClient, anthropic: f.client });
  eq(r.status, 422, "no es factura");
  eq((await r.json()).dudas, "Es una foto de un plato", "dice por qué");
  assert(!db.rpcs.some((x) => x.fn === "inv_compra_leida"), "no guarda nada");
  db = fakeDb({ guardar: { error: { message: "Esa foto ya es de la compra #7 (confirmada)" } } });
  f = fakeAnthropic(textoJson(LEIDA));
  r = await handler(pedir({ foto: FOTO }), {}, { db: db as unknown as SupabaseClient, anthropic: f.client });
  eq([r.status, (await r.json()).error], [409, "Esa foto ya es de la compra #7 (confirmada)"], "el error de la base");
});

// ---------------------------------------------------------------- Llamada desde la función «whatsapp» (llave de servicio)
const LLAVE = "sb_secret_0123456789abcdefghijklmnopqrstuv";
const ENV = { SUPABASE_URL: "https://p.supabase.co", SUPABASE_ANON_KEY: "sb_publishable_xyz", SUPABASE_SERVICE_ROLE_KEY: LLAVE };
const req = (h: Record<string, string>) => new Request("http://x/factura", { method: "POST", body: "{}", headers: h });

Deno.test("esServicio: solo la llave de servicio exacta, en Authorization o en apikey", () => {
  assert(esServicio(req({ Authorization: "Bearer " + LLAVE, apikey: LLAVE }), ENV), "como la manda la función whatsapp");
  assert(esServicio(req({ Authorization: "Bearer " + LLAVE }), ENV), "solo en Authorization");
  assert(esServicio(req({ apikey: LLAVE }), ENV), "solo en apikey");
  assert(!esServicio(req({ Authorization: "Bearer eyJhbGciOiJFUzI1NiJ9.sesion.firma", apikey: "sb_publishable_xyz" }), ENV), "una sesión de Gestión");
  assert(!esServicio(req({ Authorization: "Bearer " + LLAVE.slice(0, -1) + "w" }), ENV), "casi igual no vale");
  assert(!esServicio(req({ Authorization: "Bearer " + LLAVE + "x" }), ENV), "más larga no vale");
  assert(!esServicio(req({ Authorization: "Bearer " }), { ...ENV, SUPABASE_SERVICE_ROLE_KEY: "" }), "sin llave configurada nunca");
  assert(!esServicio(req({ apikey: "" }), { ...ENV, SUPABASE_SERVICE_ROLE_KEY: "" }), "vacía con vacía tampoco");
  assert(!esServicio(req({ Authorization: "Bearer corta" }), { ...ENV, SUPABASE_SERVICE_ROLE_KEY: "corta" }), "una llave corta no se acepta");
});

Deno.test("clienteDb: el servicio usa su propia llave; los demás, la llave pública con su sesión", () => {
  const hechos: { url: string; key: string; opts: Row }[] = [];
  const crear = (url: string, key: string, opts: Record<string, unknown>) => { hechos.push({ url, key, opts }); return {} as SupabaseClient; };
  let r = clienteDb(req({ Authorization: "Bearer " + LLAVE, apikey: LLAVE }), ENV, crear);
  assert(r.servicio, "servicio");
  eq([hechos[0].url, hechos[0].key, hechos[0].opts], [ENV.SUPABASE_URL, LLAVE, { auth: { persistSession: false } }], "cliente de servicio, sin pasarle cabeceras de afuera");
  r = clienteDb(req({ Authorization: "Bearer jwt.de.edgar", apikey: "sb_publishable_xyz" }), ENV, crear);
  assert(!r.servicio, "sesión");
  eq([hechos[1].key, hechos[1].opts], ["sb_publishable_xyz", { global: { headers: { Authorization: "Bearer jwt.de.edgar" } }, auth: { persistSession: false } }], "con la sesión de quien llama");
});

Deno.test("handler: «por» solo cuenta cuando llama el servicio (WhatsApp); con una sesión anota la base", async () => {
  for (const [h, esperado] of [[{ Authorization: "Bearer " + LLAVE, apikey: LLAVE }, "WhatsApp"], [{ Authorization: "Bearer jwt.de.edgar" }, ""]] as const) {
    const db = fakeDb();
    const { client } = fakeAnthropic(textoJson(LEIDA));
    const r = await handler(new Request("http://x/factura", { method: "POST", body: JSON.stringify({ foto: FOTO, por: "WhatsApp" }), headers: h }), ENV,
      { db: db as unknown as SupabaseClient, anthropic: client });
    eq(r.status, 200, "ok");
    eq(db.rpcs.find((x) => x.fn === "inv_compra_leida")!.args.p_por, esperado, "p_por");
  }
});

Deno.test("handler: sin la clave de Claude lo dice claro y no guarda nada", async () => {
  const db = fakeDb();
  const r = await handler(pedir({ foto: FOTO }), { SUPABASE_URL: "https://p.supabase.co" }, { db: db as unknown as SupabaseClient });
  eq(r.status, 503, "503");
  const j = await r.json();
  assert(String(j.error).startsWith("Falta poner la clave de Claude (ANTHROPIC_API_KEY)") && !String(j.error).endsWith("."), "dice qué falta, sin punto final (WhatsApp agrega lo suyo)");
  assert(!db.rpcs.some((x) => x.fn === "inv_compra_leida"), "no guarda nada");
});

// ---------------------------------------------------------------- Cuando la API de Claude no lee
// Claude simulado que responde con un error de la API (o sin red), como lo manda la API: {type:"error", error:{type, message}}
function claudeConError(status: number | null, tipo = "", mensaje = "") {
  const fetchFn = async () => {
    if (status === null) throw new TypeError("network down");
    return new Response(JSON.stringify({ type: "error", error: { type: tipo, message: mensaje }, request_id: "req_prueba" }),
      { status, headers: { "content-type": "application/json", "request-id": "req_prueba" } });
  };
  return new Anthropic({ apiKey: "test", fetch: fetchFn as typeof fetch, maxRetries: 0 });
}

Deno.test("handler: cuando la API no lee, dice el motivo claro, sin punto final, y no guarda nada", async () => {
  const casos: [number | null, string, string, number, RegExp, boolean][] = [
    [400, "invalid_request_error", "Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.",
      402, /^La cuenta de Claude no tiene saldo/, false],
    [400, "invalid_request_error", "max_tokens: Field required", 502, /^Claude no aceptó la lectura \(error 400: max_tokens: Field required\)$/, false],
    [401, "authentication_error", "invalid x-api-key", 500, /^La clave de Claude no sirve/, false],
    [402, "billing_error", "Billing problem", 402, /no tiene saldo/, false],
    [403, "permission_error", "Not allowed", 500, /no tiene permiso/, false],
    [429, "rate_limit_error", "Too many requests", 429, /ocupada/, true],
    [529, "overloaded_error", "Overloaded", 503, /saturada/, true],
    [null, "", "", 504, /No se pudo hablar con la IA/, true],
  ];
  const logs: string[] = [];
  const log = console.log;
  console.log = (...a: unknown[]) => { logs.push(a.join(" ")); };
  try {
    for (const [status, tipo, mensaje, esperado, texto, reintento] of casos) {
      const db = fakeDb();
      const r = await handler(pedir({ foto: FOTO }), {}, { db: db as unknown as SupabaseClient, anthropic: claudeConError(status, tipo, mensaje) });
      const j = await r.json();
      eq(r.status, esperado, `estado con ${status}`);
      assert(texto.test(String(j.error)), `texto con ${status}: ${j.error}`);
      assert(!String(j.error).endsWith("."), `sin punto final con ${status} (WhatsApp y Gestión agregan lo suyo): ${j.error}`);
      eq(Boolean(j.retry), reintento, `reintento con ${status}`);
      assert(!db.rpcs.some((x) => x.fn === "inv_compra_leida"), `no guarda nada con ${status}`);
    }
  } finally { console.log = log; }
  const l400 = logs.find((x) => x.includes("respondió 400")) ?? "";
  assert(l400.includes("invalid_request_error") && l400.includes("req_prueba") && l400.includes("credit balance is too low"), "el registro guarda código, tipo, pedido y el motivo: " + l400);
  assert(!logs.some((x) => x.includes("test")), "el registro nunca lleva la clave");
});

Deno.test("las fallas propias de la lectura tampoco llevan punto final", async () => {
  const casos: Row[] = [
    { stop_reason: "refusal", stop_details: null, content: [] },
    { stop_reason: "max_tokens", content: [{ type: "text", text: "{" }] },
    { stop_reason: "end_turn", content: [{ type: "text", text: "no es json" }] },
  ];
  for (const c of casos) {
    const r = await handler(pedir({ foto: FOTO }), {}, { db: fakeDb() as unknown as SupabaseClient, anthropic: fakeAnthropic(c).client });
    const j = await r.json();
    assert(r.status >= 400 && !String(j.error).endsWith("."), `${c.stop_reason}: ${j.error}`);
  }
});
