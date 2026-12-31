// Pruebas de la función nex sin red: Claude y Supabase simulados.
// Ejecutar:  deno test supabase/functions/tests/nex_test.ts
import Anthropic from "npm:@anthropic-ai/sdk@1.3.0";
import { createClient } from "npm:@supabase/supabase-js@2.118.0";
import { converse, esCaida, fetchConTope, handler, matchByName, mirarFoto, NO_RESPONDE, nuevoClaude, runTool, SYSTEM_PROMPT, TIEMPOS, TOOLS } from "../nex/index.ts";

function assert(cond: unknown, msg: string) { if (!cond) throw new Error(msg); }
function eq(a: unknown, b: unknown, msg: string) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); }

// ---------------------------------------------------------------- Supabase simulado
type Row = Record<string, unknown>;
function fakeDb(tables: Record<string, Row[]>) {
  const rpcCalls: { fn: string; args: Row }[] = [];
  const db = {
    rpcCalls,
    from(t: string) {
      let rows = [...(tables[t] ?? [])];
      const q = {
        upsert(row: Row) { (db as { upserts: { table: string; row: Row }[] }).upserts.push({ table: t, row }); (tables[t] = tables[t] ?? []).push(row); return Promise.resolve({ data: null, error: null }); },
        select() { return q; },
        order(c: string, o?: { ascending?: boolean }) { rows.sort((a, b) => (a[c]! > b[c]! ? 1 : -1) * (o?.ascending === false ? -1 : 1)); return q; },
        eq(c: string, v: unknown) { rows = rows.filter((r) => r[c] === v); return q; },
        gte(c: string, v: string) { rows = rows.filter((r) => String(r[c]) >= v); return q; },
        limit(n: number) { rows = rows.slice(0, n); return q; },
        then(res: (v: { data: Row[]; error: null }) => unknown) { return Promise.resolve({ data: rows, error: null }).then(res); },
      };
      return q;
    },
    upserts: [] as { table: string; row: Row }[],
    rpc(fn: string, args: Row) {
      rpcCalls.push({ fn, args });
      const ing = tables.ingredients.find((i) => String(i.id) === args.p_ingredient)!;
      const f: Record<string, number> = { kg: 1000, g: 1, l: 1000, ml: 1, unidad: 1 };
      const q = Number(args.p_qty) * f[String(args.p_unit)] / f[String(ing.buy_unit)];
      const before = Number(ing.stock_qty);
      ing.stock_qty = args.p_kind === "conteo" ? q : args.p_kind === "ajuste" ? before + q : before - q;
      return Promise.resolve({ data: { stock: ing.stock_qty, unit: ing.buy_unit, cost: Math.abs(Number(ing.stock_qty) - before) * 5, below_min: Number(ing.stock_qty) < Number(ing.min_qty), min: ing.min_qty }, error: null });
    },
  };
  return db;
}
const baseTables = () => ({
  ingredients: [
    { id: 1, name: "Pechuga de pollo", buy_unit: "kg", stock_qty: 5, min_qty: 4, buy_price: 5, buy_qty: 1 },
    { id: 2, name: "Pollo molido", buy_unit: "kg", stock_qty: 2, min_qty: 0, buy_price: 4, buy_qty: 1 },
    { id: 3, name: "Aceite", buy_unit: "l", stock_qty: 3, min_qty: 2, buy_price: 3, buy_qty: 1 },
  ],
  dishes: [{ id: 10, name: "Pollo Saiyan", variants: [{ label: "Peq" }, { label: "Gr" }] }],
  recipe_items: [
    { dish_id: 10, variant: "Peq", ingredient_id: 1, qty: 200, unit: "g", position: 0 },
    { dish_id: 10, variant: "Gr", ingredient_id: 1, qty: 400, unit: "g", position: 0 },
  ],
  inventory_movements: [] as Row[],
});

// ---------------------------------------------------------------- Claude simulado
// Cada paso del guion es la respuesta a un pedido; «cuelga» = no contesta nunca (como una red trabada) hasta que cortan el
// pedido, y { status } = un error de la API (por ejemplo 529, saturada)
function fakeAnthropic(script: (Row | "cuelga")[]) {
  const requests: { body: Row; headers: Headers }[] = [];
  const fetchFn = async (_url: string | URL | Request, init?: RequestInit) => {
    requests.push({ body: JSON.parse(String(init!.body)), headers: new Headers(init!.headers) });
    const msg = script[requests.length - 1];
    if (msg === "cuelga") return colgado(init?.signal);
    if (msg && typeof msg.status === "number") {
      return new Response(JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } }),
        { status: msg.status, headers: { "content-type": "application/json", "x-should-retry": "false" } });
    }
    return new Response(JSON.stringify({ id: `msg_${requests.length}`, type: "message", role: "assistant", model: "claude-opus-5-5", usage: { input_tokens: 1, output_tokens: 1 }, stop_sequence: null, ...msg }),
      { status: 200, headers: { "content-type": "application/json" } });
  };
  return { client: new Anthropic({ apiKey: "test", fetch: fetchFn as typeof fetch, maxRetries: 0 }), requests };
}
// Un pedido que no contesta nunca: solo termina cuando lo cortan
function colgado(signal?: AbortSignal | null) {
  return new Promise<Response>((_ok, mal) => {
    const corta = () => mal(new DOMException("cortado", "AbortError"));
    if (signal?.aborted) corta(); else signal?.addEventListener("abort", corta, { once: true });
  });
}

Deno.test("las herramientas son estrictas y sin campos extra", () => {
  for (const t of TOOLS) {
    assert(t.strict === true, `${t.name} debe ser strict`);
    const s = t.input_schema as { additionalProperties?: boolean; required?: string[]; properties?: Row };
    eq(s.additionalProperties, false, `${t.name} additionalProperties`);
    eq([...(s.required ?? [])].sort(), Object.keys(s.properties ?? {}).sort(), `${t.name} required = todas las propiedades`);
  }
});

Deno.test("buscar insumos por nombre: exacto, parcial y ambiguo", () => {
  const ings = baseTables().ingredients;
  eq(matchByName(ings, "aceite").one?.id, 3, "exacto sin mayúsculas");
  eq(matchByName(ings, "pechuga").one?.id, 1, "parcial único");
  eq(matchByName(ings, "pollo").many?.map((i) => i.id), [1, 2], "ambiguo devuelve opciones");
  eq(matchByName(ings, "harina").many, [], "nada encontrado");
});

Deno.test("«se quemaron 2 kilos de pechuga» registra la merma con el empleado y confirma", async () => {
  const tables = baseTables(), db = fakeDb(tables);
  const { client, requests } = fakeAnthropic([
    { stop_reason: "tool_use", content: [
      { type: "thinking", thinking: "", signature: "sig-1" },
      { type: "tool_use", id: "tu_1", name: "registrar_merma", input: { insumo: "pechuga", cantidad: 2, unidad: "kg", motivo: "se quemó" } },
    ] },
    { stop_reason: "end_turn", content: [{ type: "text", text: "Listo Carlos, registré 2 kilos de pechuga de pollo como merma." }] },
  ]);
  const history = [{ role: "user" as const, content: "[Habla: Carlos] se quemaron 2 kilos de pechuga" }];
  // deno-lint-ignore no-explicit-any
  const out = await converse(client, db as any, history, 21);

  // Petición a Claude
  const first = requests[0];
  eq(first.body.model, "claude-opus-5-5", "modelo");
  eq(first.body.fallbacks, "default", "respaldo ante rechazos");
  assert(String(first.headers.get("anthropic-beta")).includes("server-side-fallback-2026-07-01"), "cabecera beta del respaldo");
  eq((first.body.output_config as Row).effort, "low", "esfuerzo bajo para voz");
  eq(((first.body.system as Row[])[0]).text, SYSTEM_PROMPT, "personalidad");
  eq(((first.body.system as Row[])[0]).cache_control, { type: "ephemeral" }, "caché de las instrucciones");
  assert(!("thinking" in first.body), "no se desactiva el razonamiento");

  // Acción en la base de datos
  eq(db.rpcCalls.length, 1, "una llamada a la base");
  eq(db.rpcCalls[0].args, { p_ingredient: "1", p_kind: "merma", p_qty: 2, p_unit: "kg", p_reason: "se quemó", p_employee: "21", p_source: "nex" }, "argumentos de register_movement");
  eq(tables.ingredients[0].stock_qty, 3, "stock 5 → 3 kg");

  // Resultado devuelto a Claude
  const second = requests[1].body.messages as Row[];
  eq(second.length, 3, "historial: usuario, asistente, resultado");
  eq((second[1].content as Row[])[0], { type: "thinking", thinking: "", signature: "sig-1" }, "el razonamiento se reenvía intacto");
  const tr = (second[2].content as Row[])[0] as Row;
  eq(tr.tool_use_id, "tu_1", "resultado ligado a la llamada");
  const parsed = JSON.parse(String(tr.content));
  eq(parsed.stock_ahora, "3 kg", "stock en el resultado");
  eq(parsed.bajo_minimo, true, "avisa que quedó bajo el mínimo (3 < 4)");

  // Respuesta para la tablet
  eq(out.reply, "Listo Carlos, registré 2 kilos de pechuga de pollo como merma.", "respuesta hablada");
  eq(out.added.length, 3, "se devuelven los 3 mensajes nuevos para que la tablet los guarde");
});

Deno.test("nombre ambiguo: no registra nada y devuelve opciones", async () => {
  const db = fakeDb(baseTables());
  // deno-lint-ignore no-explicit-any
  const r = await runTool(db as any, "registrar_merma", { insumo: "pollo", cantidad: 1, unidad: "kg", motivo: "x" }, 21) as Row;
  eq(db.rpcCalls.length, 0, "no toca la base");
  eq(r.opciones, ["Pechuga de pollo", "Pollo molido"], "opciones para preguntar");
});

Deno.test("receta: pregunta el tamaño si no se dijo, y responde si se dijo", async () => {
  const db = fakeDb(baseTables());
  // deno-lint-ignore no-explicit-any
  const a = await runTool(db as any, "consultar_receta", { plato: "pollo saiyan", tamano: "" }, null) as Row;
  eq(a.tamanos, ["Peq", "Gr"], "pregunta el tamaño");
  // deno-lint-ignore no-explicit-any
  const b = await runTool(db as any, "consultar_receta", { plato: "pollo saiyan", tamano: "gr" }, null) as Row;
  eq(b.ingredientes, ["Pechuga de pollo: 400 g"], "ingredientes del grande");
});

Deno.test("anular el último registro propio deshace el cambio de stock", async () => {
  const tables = baseTables();
  tables.inventory_movements.push({ id: 7, ingredient_id: 3, kind: "merma", delta: -0.5, reason: "se cayó", employee_id: 21, source: "nex", created_at: new Date().toISOString() });
  tables.ingredients[2].stock_qty = 2.5;
  const db = fakeDb(tables);
  // deno-lint-ignore no-explicit-any
  const r = await runTool(db as any, "anular_ultimo", {}, 21) as Row;
  eq(r, { anulado: "merma", insumo: "Aceite" }, "anulado");
  eq(db.rpcCalls[0].args.p_kind, "ajuste", "con un ajuste");
  eq(tables.ingredients[2].stock_qty, 3, "stock vuelve a 3 L");
});

Deno.test("si Claude rechaza, responde con amabilidad y no guarda nada", async () => {
  const db = fakeDb(baseTables());
  const { client } = fakeAnthropic([{ stop_reason: "refusal", content: [], stop_details: { type: "refusal", category: null, explanation: null } }]);
  // deno-lint-ignore no-explicit-any
  const out = await converse(client, db as any, [{ role: "user", content: "[Habla: Ana] hola" }], 1);
  eq(out.added, [], "nada que guardar");
  assert(out.reply.length > 0, "responde algo");
});

Deno.test("avisos: lista solo los vigentes no leídos y para su área; confirmar los marca leídos", async () => {
  const t = { ...baseTables(),
    employees: [{ id: 7, job_title: "Mesera" }, { id: 8, job_title: "Cocinero" }],
    announcements: [
      { id: 1, title: "Delantal negro", body: "Desde el lunes", audience: "todos", expires_at: null, active: true },
      { id: 2, title: "Solo cocina", body: "", audience: "cocina", expires_at: null, active: true },
      { id: 3, title: "Vencido", body: "", audience: "todos", expires_at: "2020-01-01T00:00:00Z", active: true },
    ],
    announcement_reads: [] as Row[] };
  const db = fakeDb(t);
  const r1 = await runTool(db as never, "avisos_pendientes", {}, 7) as { aviso_id: number }[];
  eq(r1.map((a) => a.aviso_id), [1], "la mesera solo ve el aviso para todos y vigente");
  const r2 = await runTool(db as never, "avisos_pendientes", {}, 8) as { aviso_id: number }[];
  eq(r2.map((a) => a.aviso_id), [1, 2], "el cocinero también ve el de cocina");
  eq(await runTool(db as never, "confirmar_aviso", { aviso_id: 1 }, 7), { confirmado: 1 }, "confirma el aviso");
  const r3 = await runTool(db as never, "avisos_pendientes", {}, 7) as { mensaje: string };
  assert(r3.mensaje, "ya no le queda nada pendiente");
});

Deno.test("resumen del turno: cola de cocina, agotados y lo que queda poco afuera", async () => {
  const now = Date.now(), iso = (m: number) => new Date(now - m * 60e3).toISOString();
  const t = { ...baseTables(),
    pos_items: [
      { name: "Teuchi", qty: 2, sent_at: iso(25), ready_at: null, status: "enviado" },
      // listo justo ahora: así cuenta como «de hoy» aunque la prueba corra pasada la medianoche de Venezuela
      { name: "Gyozas", qty: 1, sent_at: iso(10), ready_at: iso(0), status: "enviado" },
    ],
    dishes: [{ name: "Luffy", available: false }],
    announcements: [{ title: "Reunión martes", expires_at: null, active: true }] };
  t.ingredients.push({ id: 99, name: "Agua", buy_unit: "unidad", stock_qty: 2, min_qty: 6, buy_price: 1, buy_qty: 1, zone: "afuera", inv_active: true } as never);
  const r = await runTool(fakeDb(t) as never, "resumen_turno", {}, 7) as Record<string, unknown>;
  eq(r.platos_en_cola, 1, "un plato esperando");
  eq(r.comanda_mas_atrasada_min, 25, "el más atrasado lleva 25 min");
  eq(r.promedio_cocina_hoy_min, 10, "promedio de hoy 10 min");
  eq(r.agotados, ["Luffy"], "agotados");
  eq(r.queda_poco_afuera, ["Agua"], "queda poco afuera");
});

// ---------------------------------------------------------------- Cámaras
function fakeCamDb(tables: Record<string, Row[]>, fotoId = 41, respuestas: Record<string, unknown> = {}) {
  const rpcCalls: { fn: string; args: Row }[] = [];
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 0xff, 0xd9]);
  const db = {
    rpcCalls, bytes,
    from(t: string) {
      let rows = [...(tables[t] ?? [])];
      const q = {
        select() { return q; },
        order() { return q; },
        eq(c: string, v: unknown) { rows = rows.filter((r) => r[c] === v); return q; },
        limit(n: number) { rows = rows.slice(0, n); return q; },
        then(res: (v: { data: Row[]; error: null }) => unknown) { return Promise.resolve({ data: rows, error: null }).then(res); },
      };
      return q;
    },
    rpc(fn: string, args: Row) {
      rpcCalls.push({ fn, args });
      return Promise.resolve({ data: fn in respuestas ? respuestas[fn] : fn === "cam_pedir_foto" ? fotoId : true, error: null });
    },
    storage: { from: (_b: string) => ({ download: (_p: string) => Promise.resolve({ data: new Blob([bytes]), error: null }) }) },
  };
  return db;
}
const CAMS = [{ id: 1, nombre: "Cocina", area: "cocina", canal: 1, solo_dueno: false, que_mirar: "que esté limpia", activa: true },
              { id: 2, nombre: "Caja", area: "caja", canal: 2, solo_dueno: true, que_mirar: "", activa: true }];

Deno.test("ver_camara: sin cámaras instaladas lo dice, y desde la cocina no se ve la de la caja", async () => {
  const { client } = fakeAnthropic([]);
  const r1 = await runTool(fakeCamDb({ cam_camaras: [] }) as never, "ver_camara", { camara: "", pregunta: "¿hay gente?", detalle: "normal" }, 7, { anthropic: client, role: "cocina" }) as Row;
  assert(/todavía no están instaladas/.test(String(r1.error)), "sin cámaras: lo dice");
  const r2 = await runTool(fakeCamDb({ cam_camaras: CAMS }) as never, "ver_camara", { camara: "caja", pregunta: "¿hay gente?", detalle: "normal" }, 7, { anthropic: client, role: "cocina" }) as Row;
  assert(/No encontré la cámara «caja»/.test(String(r2.error)) && JSON.stringify(r2.camaras) === '["Cocina"]', "la cocina solo ve las cámaras que no son solo del dueño");
});

// Respuesta de Claude con salida estructurada: el JSON va en el bloque de texto
const jsonFoto = (o: Row) => ({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(o) }] });

Deno.test("ver_camara: pide la foto, la mira con visión aparte, anota lo que vio y alerta al dueño", async () => {
  const db = fakeCamDb({ cam_camaras: CAMS, cam_fotos: [{ id: 41, path: "2026-11/41-abcdef0123456789.jpg", error: null, lista_at: new Date().toISOString() }] });
  const { client, requests } = fakeAnthropic([jsonFoto({ resumen: "La cocina está ordenada, pero hay una olla en el piso junto a la nevera.", alerta: true, platos_en_pase: 2, personas_trabajando: 1 })]);
  const r = await runTool(db as never, "ver_camara", { camara: "Cocina", pregunta: "¿Está limpia la cocina?", detalle: "normal" }, 7, { anthropic: client, role: "cocina", esperaMs: 2000 }) as Row;
  eq(r.lo_que_se_ve, "La cocina está ordenada, pero hay una olla en el piso junto a la nevera.", "devuelve lo que vio");
  eq(r.alerta, true, "marca la alerta");
  eq(r.numeros, { platos_en_pase: 2, personas_trabajando: 1 }, "y lo que contó en el pase");
  eq(db.rpcCalls[1].args.p_numeros, { platos_en_pase: 2, personas_trabajando: 1 }, "anota los números junto con lo que vio");
  const body = requests[0].body as { model: string; system: string; messages: { content: Row[] }[] };
  const img = body.messages[0].content[0] as { type: string; source: { media_type: string; data: string } };
  eq(img.type, "image", "manda la foto como imagen");
  eq(img.source.media_type, "image/jpeg", "en JPEG");
  eq(img.source.data, btoa(String.fromCharCode(...db.bytes)), "con los bytes de la foto en base64");
  eq(body.model, "claude-opus-5-5", "con el mismo modelo de Nex");
  assert(/No digas quién es una persona por su cara/.test(body.system), "sin reconocer caras");
  assert(/que esté limpia/.test(String((body.messages[0].content[1] as Row).text)), "le dice qué se vigila en esa cámara");
  eq(db.rpcCalls.map((c) => c.fn), ["cam_pedir_foto", "cam_anotar", "pos_alerta"], "pide la foto, anota y avisa al dueño");
  eq(db.rpcCalls[0].args.p_camara, 1, "la foto es de la cámara de la cocina");
  assert(/Cocina/.test(String(db.rpcCalls[2].args.p_titulo)), "el aviso dice qué cámara");
});

Deno.test("ver_camara: si el puente no pudo tomar la foto, lo explica", async () => {
  const db = fakeCamDb({ cam_camaras: CAMS, cam_fotos: [{ id: 41, path: null, error: "no se llega al grabador (EHOSTUNREACH)", lista_at: new Date().toISOString() }] });
  const { client, requests } = fakeAnthropic([]);
  const r = await runTool(db as never, "ver_camara", { camara: "cocina", pregunta: "¿hay gente?", detalle: "normal" }, 7, { anthropic: client, role: "dueño", esperaMs: 1500 }) as Row;
  assert(/No pude ver la cámara Cocina: no se llega al grabador/.test(String(r.error)), "dice por qué no pudo");
  eq(requests.length, 0, "no gasta una llamada a Claude sin foto");
});

// ---------------------------------------------------------------- Caídas (auditoría del 31/12): Claude o la base que no contestan
// Supabase de pruebas en esta máquina: cada dirección contesta lo que diga «rutas» (lo demás, 404). cuelga() = no contesta hasta
// que el cliente corta (o hasta soltar() al terminar la prueba).
async function supabaseFalso(rutas: Record<string, (req: Request) => Response | Promise<Response>>) {
  const pedidos: string[] = [];
  let soltar = () => {};
  const suelto = new Promise<void>((r) => (soltar = r));
  const server = Deno.serve({ hostname: "127.0.0.1", port: 0, onListen() {} }, (req) => {
    const p = new URL(req.url).pathname;
    pedidos.push(p);
    const r = rutas[p];
    return r ? r(req) : new Response("{}", { status: 404 });
  });
  const env = { SUPABASE_URL: `http://127.0.0.1:${(server.addr as Deno.NetAddr).port}`, SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service", ANTHROPIC_API_KEY: "test" };
  const cuelga = (req: Request) => new Promise<Response>((r) => {
    const fin = () => r(new Response("tarde", { status: 504 }));
    req.signal.addEventListener("abort", fin, { once: true });
    suelto.then(fin);
  });
  return { env, pedidos, cuelga, cerrar: async () => { soltar(); await server.shutdown(); } };
}
const pedirNex = (body: Row) => new Request("https://x/nex", { method: "POST", headers: { Authorization: "Bearer cocina", "Content-Type": "application/json" }, body: JSON.stringify(body) });
const HOLA = { messages: [{ role: "user", content: "[Habla: Rosa] hola" }], employee_id: 7 };
const sinSanitizar = { sanitizeResources: false, sanitizeOps: false };

Deno.test("el plazo de la función vence antes que el corte de la tablet (45 s), con un margen para la red", async () => {
  const html = await Deno.readTextFile(new URL("../../../cocina.html", import.meta.url));
  const tope = Number((html.match(/NEX_TOPE_MS = (\d+)/) ?? [])[1]);
  assert(tope >= 40000 && tope <= 60000, "la tablet corta a los " + tope + " ms");
  assert(TIEMPOS.totalMs + 3000 <= tope, `la función (${TIEMPOS.totalMs} ms) contesta antes de que la tablet corte (${tope} ms)`);
  assert(TIEMPOS.claudeMs < TIEMPOS.totalMs && TIEMPOS.baseMs < TIEMPOS.totalMs && TIEMPOS.reintentos <= 2, "tiempos de cada pedido menores que el plazo, pocos reintentos");
});

Deno.test("Claude que no contesta: cada intento se corta a su tiempo y se reintenta una sola vez", async () => {
  let intentos = 0;
  const client = nuevoClaude("test", { ...TIEMPOS, claudeMs: 150, reintentos: 1 },
    ((_u: string | URL | Request, init?: RequestInit) => { intentos++; return colgado(init?.signal); }) as typeof fetch);
  const t0 = Date.now();
  let err: unknown;
  try { await client.beta.messages.create({ model: "modelo-de-prueba", max_tokens: 10, messages: [{ role: "user", content: "hola" }] }); } catch (e) { err = e; }
  eq(intentos, 2, "un intento y un solo reintento");
  assert(err instanceof Anthropic.APIConnectionTimeoutError, "sale como tiempo agotado (" + err + ")");
  assert(esCaida(err), "y cuenta como «Nex no responde»");
  assert(Date.now() - t0 < 3000, `no se queda colgada (${Date.now() - t0} ms)`);
});

Deno.test({ name: "Claude no contesta: la tablet recibe «nex_no_responde» con su aviso antes de su corte", ...sinSanitizar, async fn() {
  const sb = await supabaseFalso({ "/rest/v1/rpc/staff_role": () => Response.json("cocina") });
  try {
    // a) sin respuesta: vence el plazo de toda la respuesta
    const a = fakeAnthropic(["cuelga"]);
    let t0 = Date.now();
    let r = await handler(pedirNex(HOLA), sb.env, a.client, { ...TIEMPOS, totalMs: 500 });
    let j = await r.json();
    eq([r.status, j.error, j.mensaje, j.retry], [504, "nex_no_responde", NO_RESPONDE, true], "504 con el aviso en español");
    assert(Date.now() - t0 < 2000, `contesta al vencer el plazo (${Date.now() - t0} ms)`);
    eq(a.requests.length, 1, "un pedido a Claude");
    // b) cada intento a Claude tiene su propio tiempo límite, aunque quede plazo
    const b = fakeAnthropic(["cuelga"]);
    t0 = Date.now();
    r = await handler(pedirNex(HOLA), sb.env, b.client, { ...TIEMPOS, claudeMs: 200, totalMs: 10000 });
    j = await r.json();
    eq([r.status, j.error], [504, "nex_no_responde"], "tiempo agotado en Claude: el mismo aviso");
    assert(Date.now() - t0 < 2000, `corta a los 200 ms del intento (${Date.now() - t0} ms)`);
    // c) Claude saturada (529): el mismo aviso, no «Error de Claude»
    const c = fakeAnthropic([{ status: 529 }]);
    r = await handler(pedirNex(HOLA), sb.env, c.client);
    j = await r.json();
    eq([r.status, j.error, j.mensaje], [504, "nex_no_responde", NO_RESPONDE], "Claude saturada: el mismo aviso");
  } finally {
    await sb.cerrar();
  }
}});

Deno.test({ name: "la base no contesta o está caída: «Nex no responde» (no «sin acceso»), sin quedarse colgada", ...sinSanitizar, async fn() {
  let caida = 0;
  const sb = await supabaseFalso({
    "/rest/v1/rpc/staff_role": (req) => caida === 1 ? new Response("<html>522: Connection timed out</html>", { status: 522, headers: { "content-type": "text/html" } })
      : caida === 2 ? Response.json("cocina") : sb.cuelga(req),
    "/rest/v1/employees": (req) => sb.cuelga(req),
  });
  try {
    const t0 = Date.now();
    let r = await handler(pedirNex(HOLA), sb.env, undefined, { ...TIEMPOS, baseMs: 300 });
    let j = await r.json();
    eq([r.status, j.error, j.mensaje], [504, "nex_no_responde", NO_RESPONDE], "la base colgada al ver quién llama: el aviso, no «Sin acceso a Nex»");
    assert(Date.now() - t0 < 1500, `corta a los 300 ms (${Date.now() - t0} ms)`);
    caida = 1;
    r = await handler(pedirNex(HOLA), sb.env, undefined, { ...TIEMPOS, baseMs: 300 });
    j = await r.json();
    eq([r.status, j.error], [504, "nex_no_responde"], "la base caída (522 de Cloudflare): el mismo aviso");
    caida = 2;
    r = await handler(pedirNex({ action: "empleados" }), sb.env, undefined, { ...TIEMPOS, baseMs: 300 });
    j = await r.json();
    eq([r.status, j.error], [504, "nex_no_responde"], "la lista de quién habla, con la base colgada: el mismo aviso");
    eq(sb.pedidos.filter((p) => p === "/rest/v1/employees").length, 1, "la consulta colgada no se reintenta");
  } finally {
    await sb.cerrar();
  }
}});

Deno.test({ name: "una consulta a la base que no contesta se corta a su tiempo y no se reintenta: Nex lo cuenta", ...sinSanitizar, async fn() {
  const sb = await supabaseFalso({ "/rest/v1/ingredients": (req) => sb.cuelga(req) });
  const f = fetchConTope(300);
  try {
    const db = createClient(sb.env.SUPABASE_URL, "service", { auth: { persistSession: false }, global: { fetch: f } });
    const t0 = Date.now();
    let err: unknown;
    try { await runTool(db, "consultar_stock", { insumo: "" }, 7); } catch (e) { err = e; }
    assert(/AbortError: La base no respondió a tiempo/.test(String((err as { message?: string })?.message)), "el error dice que la base no respondió (" + JSON.stringify(err) + ")");
    assert(Date.now() - t0 < 1500, `a los 300 ms (${Date.now() - t0} ms)`);
    eq(sb.pedidos.filter((p) => p === "/rest/v1/ingredients").length, 1, "un solo pedido: la librería no lo reintenta");
  } finally {
    f.cerrar();
    await sb.cerrar();
  }
}});

Deno.test({ name: "si ya anotó una merma y después Claude no contesta, el aviso dice qué quedó anotado (para no repetirla)", ...sinSanitizar, async fn() {
  const sb = await supabaseFalso({
    "/rest/v1/rpc/staff_role": () => Response.json("cocina"),
    "/rest/v1/ingredients": () => Response.json(baseTables().ingredients),
    "/rest/v1/rpc/register_movement": () => Response.json({ stock: 3, unit: "kg", cost: 10, below_min: true, min: 4 }),
  });
  try {
    const { client, requests } = fakeAnthropic([
      { stop_reason: "tool_use", content: [{ type: "tool_use", id: "tu_1", name: "registrar_merma", input: { insumo: "pechuga", cantidad: 2, unidad: "kg", motivo: "se quemó" } }] },
      "cuelga",
    ]);
    const r = await handler(pedirNex({ messages: [{ role: "user", content: "[Habla: Rosa] se quemaron 2 kilos de pechuga" }], employee_id: 7 }), sb.env, client, { ...TIEMPOS, totalMs: 800 });
    const j = await r.json();
    eq([r.status, j.error], [504, "nex_no_responde"], "504");
    eq(j.hechos, ["merma de 2 kg de Pechuga de pollo"], "lo que quedó anotado");
    eq(j.mensaje, "Nex no responde ahora, pero alcanzó a anotar: merma de 2 kg de Pechuga de pollo. No hace falta repetirlo.", "el aviso lo dice");
    eq(sb.pedidos.filter((p) => p === "/rest/v1/rpc/register_movement").length, 1, "la merma se guardó una sola vez");
    eq(requests.length, 2, "el segundo pedido a Claude fue el que no contestó");
  } finally {
    await sb.cerrar();
  }
}});

// ---------------------------------------------------------------- Cámaras: los números de cada foto
const SALON = { id: 5, nombre: "Tokio", area: "salon", canal: 2, solo_dueno: true, que_mirar: "Mesas del salón Tokio: cuántas están ocupadas y si hay clientes esperando" };
const FOTO = { id: 77, path: "2026-12/77-0a1b2c3d4e5f6a7b.jpg", error: null, lista_at: "2026-12-30T17:40:00Z" };

Deno.test("mirarFoto (salón): pide JSON con los números del salón y lo que no se ve claro queda null", async () => {
  const db = fakeCamDb({});
  const { client, requests } = fakeAnthropic([jsonFoto({ resumen: "Seis mesas con clientes y la entrada despejada.", alerta: false, personas: 14, mesas_ocupadas: 6, clientes_esperando: null })]);
  const r = await mirarFoto(client, db as never, FOTO, SALON, SALON.que_mirar, "revisión automática") as Row;
  const body = requests[0].body as { max_tokens: number; fallbacks: string; system: string; output_config: { effort: string; format: { type: string; schema: Row } } };
  const s = body.output_config.format.schema as { properties: Record<string, Row>; required: string[]; additionalProperties: boolean };
  eq(body.output_config.format.type, "json_schema", "pide la respuesta con salida estructurada");
  eq(Object.keys(s.properties), ["resumen", "alerta", "personas", "mesas_ocupadas", "clientes_esperando"], "con lo que se ve, la alerta y los números del salón");
  eq(s.required, Object.keys(s.properties), "todos los campos son obligatorios");
  eq(s.additionalProperties, false, "y ninguno más");
  eq(s.properties.mesas_ocupadas.type, ["integer", "null"], "un número que no se ve puede ir null");
  eq([body.max_tokens, body.output_config.effort, body.fallbacks], [4000, "low", "default"], "mismo tope, esfuerzo y respaldo que antes");
  assert(String(requests[0].headers.get("anthropic-beta")).includes("server-side-fallback-2026-07-01"), "con la cabecera del respaldo");
  assert(/nunca adivines/.test(body.system) && /No digas quién es una persona por su cara/.test(body.system), "las instrucciones dicen que no adivine ni reconozca caras");
  eq(db.rpcCalls.map((c) => c.fn), ["cam_anotar"], "anota y no alerta");
  eq(db.rpcCalls[0].args, { p_foto: 77, p_pregunta: SALON.que_mirar, p_resumen: "Seis mesas con clientes y la entrada despejada.", p_alerta: false,
    p_por: "revisión automática", p_numeros: { personas: 14, mesas_ocupadas: 6, clientes_esperando: null } }, "con los números (el que no se veía, null)");
  eq(r, { camara: "Tokio", hora: "13:40", lo_que_se_ve: "Seis mesas con clientes y la entrada despejada.", alerta: false,
    numeros: { personas: 14, mesas_ocupadas: 6, clientes_esperando: null } }, "devuelve lo de siempre más los números");
});

Deno.test("mirarFoto: un número raro (con decimales, negativo o en texto) no se guarda: queda null", async () => {
  const db = fakeCamDb({});
  const { client } = fakeAnthropic([jsonFoto({ resumen: "Salón lleno.", alerta: false, personas: 2.5, mesas_ocupadas: -1, clientes_esperando: "3" })]);
  const r = await mirarFoto(client, db as never, FOTO, SALON, "¿Cuántas mesas?", "Nex") as Row;
  eq(r.numeros, { personas: null, mesas_ocupadas: null, clientes_esperando: null }, "ninguno se inventa ni se redondea");
});

Deno.test("mirarFoto: si la respuesta no calza con el esquema se pide otra vez; si vuelve a fallar no anota nada", async () => {
  const db1 = fakeCamDb({});
  const a = fakeAnthropic([{ stop_reason: "schema_enforcement_failed", content: [{ type: "text", text: '{"resumen": "Seis me' }] },
                           jsonFoto({ resumen: "Seis mesas ocupadas.", alerta: false, personas: 12, mesas_ocupadas: 6, clientes_esperando: 0 })]);
  const r1 = await mirarFoto(a.client, db1 as never, FOTO, SALON, "¿Cuántas mesas?", "Nex") as Row;
  eq([a.requests.length, r1.lo_que_se_ve, db1.rpcCalls.length], [2, "Seis mesas ocupadas.", 1], "descarta la que no calzó, pide otra y anota una sola vez");
  const db2 = fakeCamDb({});
  const b = fakeAnthropic([{ stop_reason: "max_tokens", content: [] }, { stop_reason: "end_turn", content: [{ type: "text", text: "Seis mesas ocupadas." }] }]);
  const r2 = await mirarFoto(b.client, db2 as never, FOTO, SALON, "¿Cuántas mesas?", "Nex") as Row;
  assert(/No pude leer bien la foto/.test(String(r2.error)) && b.requests.length === 2 && db2.rpcCalls.length === 0, "dos respuestas que no sirven: lo dice y no anota nada");
  const db3 = fakeCamDb({});
  const c = fakeAnthropic([{ stop_reason: "refusal", content: [], stop_details: { type: "refusal", category: null, explanation: null } }]);
  const r3 = await mirarFoto(c.client, db3 as never, FOTO, SALON, "¿Cuántas mesas?", "Nex") as Row;
  assert(/No pude describir esa foto/.test(String(r3.error)) && c.requests.length === 1 && db3.rpcCalls.length === 0, "si Claude la rechaza no insiste ni anota");
});

Deno.test("mirarFoto de una cámara sin números (la caja): solo lo que se ve y la alerta, y anota como antes", async () => {
  const db = fakeCamDb({});
  const { client, requests } = fakeAnthropic([jsonFoto({ resumen: "La caja está cerrada y no hay nadie.", alerta: false })]);
  const r = await mirarFoto(client, db as never, FOTO, CAMS[1] as never, "¿Hay alguien?", "Nex") as Row;
  const s = (requests[0].body as { output_config: { format: { schema: { properties: Row } } } }).output_config.format.schema;
  eq(Object.keys(s.properties), ["resumen", "alerta"], "a la caja no se le piden números");
  eq("p_numeros" in db.rpcCalls[0].args, false, "anota sin números, como antes");
  eq(Object.keys(r), ["camara", "hora", "lo_que_se_ve", "alerta"], "devuelve lo de siempre");
});

Deno.test({ name: "revisar_foto: el puente pide la revisión y recibe lo de siempre (cámara, lo que se ve, alerta) más los números", sanitizeResources: false, sanitizeOps: false, async fn() {
  // Supabase simulado: el puente (impresora), la foto 77 de la cámara Tokio y lo que se anota
  const llamadas: { path: string; body: unknown }[] = [];
  const server = Deno.serve({ hostname: "127.0.0.1", port: 0, onListen() {} }, async (req) => {
    const path = new URL(req.url).pathname;
    llamadas.push({ path, body: req.method === "POST" ? await req.json().catch(() => null) : null });
    if (path === "/rest/v1/rpc/staff_role") return Response.json("impresora");
    if (path === "/rest/v1/cam_fotos") return Response.json([{ ...FOTO, camara_id: 5 }]);
    if (path === "/rest/v1/cam_camaras") return Response.json([SALON]);
    if (path.startsWith("/storage/v1/object/camaras/")) return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), { headers: { "content-type": "image/jpeg" } });
    if (path === "/rest/v1/rpc/cam_anotar") return Response.json(9);
    return new Response("{}", { status: 404 });
  });
  try {
    const env = { SUPABASE_URL: `http://127.0.0.1:${(server.addr as Deno.NetAddr).port}`, SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" };
    const { client } = fakeAnthropic([jsonFoto({ resumen: "Cinco mesas con clientes y dos personas en la puerta.", alerta: false, personas: 13, mesas_ocupadas: 5, clientes_esperando: 2 })]);
    const res = await handler(new Request("https://x/nex", { method: "POST", headers: { Authorization: "Bearer puente" },
      body: JSON.stringify({ action: "revisar_foto", foto_id: 77 }) }), env, client);
    eq(res.status, 200, "responde bien");
    eq(await res.json(), { camara: "Tokio", hora: "13:40", lo_que_se_ve: "Cinco mesas con clientes y dos personas en la puerta.", alerta: false,
      numeros: { personas: 13, mesas_ocupadas: 5, clientes_esperando: 2 } }, "el puente recibe lo de siempre y los números");
    const anotar = llamadas.find((l) => l.path === "/rest/v1/rpc/cam_anotar")?.body as Row;
    eq([anotar.p_numeros, anotar.p_por], [{ personas: 13, mesas_ocupadas: 5, clientes_esperando: 2 }, "revisión automática"], "y quedan anotados como revisión automática");
  } finally {
    await server.shutdown();
  }
}});

// ---------------------------------------------------------------- Cámaras: indicadores_camaras (datos inventados)
const diaTurno = (diasAtras: number) => new Date(Date.now() - 10 * 3600e3 - diasAtras * 864e5).toISOString().slice(0, 10);
const IND = {
  hoy: diaTurno(0), desde: diaTurno(1), hasta: diaTurno(1), dias: 1, lecturas: 9,
  camaras: [
    { id: 1, nombre: "Edo", area: "salon", salon: "Edo", revisar_cada_min: null, mesas_total: 5, lecturas: 4, veces_sin_cuenta: 1,
      horas: [{ hora: 13, lecturas: 4, mesas_ocupadas: 3.5, mesas_ocupadas_max: 5 }], mas_lleno: { at: "x", dia: diaTurno(1), hora: "13:20", mesas_ocupadas: 5 }, mas_esperando: null },
    { id: 2, nombre: "Tokio", area: "salon", salon: "Tokio", revisar_cada_min: 30, mesas_total: 8, lecturas: 3, veces_sin_cuenta: 1,
      horas: [{ hora: 12, lecturas: 1, mesas_ocupadas: 4.0 }, { hora: 13, lecturas: 2, mesas_ocupadas: 7.5, mesas_ocupadas_max: 8, mesas_con_cuenta: 6.5, veces_sin_cuenta: 1 }],
      mas_lleno: { at: "2026-12-30T17:20:00+00:00", dia: diaTurno(1), hora: "13:20", mesas_ocupadas: 8, personas: 21 },
      mas_esperando: { at: "y", dia: diaTurno(1), hora: "13:40", clientes_esperando: 3 } },
    { id: 3, nombre: "Cocina", area: "cocina", salon: null, revisar_cada_min: null, mesas_total: null, lecturas: 2, veces_sin_cuenta: null,
      horas: [{ hora: 13, lecturas: 2, platos_en_pase: 4.0, platos_en_pase_max: 5 }], mas_lleno: { at: "z", dia: diaTurno(1), hora: "13:30", platos_en_pase: 5 }, mas_esperando: null },
  ],
  sin_cuenta: [
    { at: "a", dia: diaTurno(1), hora: "13:20", camara: "Tokio", salon: "Tokio", mesas_ocupadas: 8, mesas_con_cuenta: 6, diferencia: 2, resumen: "Salón lleno.", foto: "2026-12/1-a.jpg" },
    { at: "b", dia: diaTurno(1), hora: "13:05", camara: "Edo", salon: "Edo", mesas_ocupadas: 4, mesas_con_cuenta: 3, diferencia: 1, resumen: "Cuatro mesas.", foto: null },
  ],
  sin_cuenta_total: 2,
};

Deno.test("indicadores_camaras: solo el dueño con los dos pasos, como sus cámaras", async () => {
  for (const role of ["cocina", "sala", "sin-dos-pasos", undefined]) {
    const db = fakeCamDb({}, 41, { cam_indicadores: IND });
    const r = await runTool(db as never, "indicadores_camaras", { desde: "ayer", hasta: "", camara: "Tokio" }, 7, { role }) as Row;
    assert(/solo el dueño/.test(String(r.error)) && db.rpcCalls.length === 0, `${role ?? "sin rol"}: no los ve ni se consulta la base`);
  }
});

Deno.test("indicadores_camaras: «¿a qué hora se llenó Tokio ayer?» pide ese día y responde solo de Tokio", async () => {
  const db = fakeCamDb({}, 41, { cam_indicadores: IND });
  const r = await runTool(db as never, "indicadores_camaras", { desde: "ayer", hasta: "", camara: "Tokio" }, 7, { role: "dueño" }) as Row;
  eq(db.rpcCalls[0], { fn: "cam_indicadores", args: { p_desde: diaTurno(1), p_hasta: diaTurno(1) } }, "pide el día de ayer (día del turno, como la caja)");
  const cams = r.camaras as Row[];
  eq(cams.map((c) => c.camara), ["Tokio"], "solo Tokio");
  eq(cams[0].mas_lleno, { dia: diaTurno(1), hora: "13:20", mesas_ocupadas: 8, personas: 21 }, "el momento en que se llenó (8 mesas a la 1 y 20)");
  eq([cams[0].mesas_del_salon, cams[0].revision_automatica, cams[0].veces_mesas_sin_cuenta], [8, "cada 30 min", 1], "con las mesas del salón, la revisión y las veces sin cuenta");
  eq((cams[0].mas_clientes_esperando as Row).clientes_esperando, 3, "y cuándo hubo más clientes esperando");
  eq((cams[0].por_hora as Row[]).map((h) => h.hora), [12, 13], "por hora");
  eq(r.mesas_sin_cuenta, [{ dia: diaTurno(1), hora: "13:20", camara: "Tokio", salon: "Tokio", mesas_ocupadas: 8, mesas_con_cuenta: 6, diferencia: 2 }],
    "las mesas sin cuenta de Tokio, sin la foto ni el texto");
});

Deno.test("indicadores_camaras: los días y las cámaras se entienden como se dicen", async () => {
  const pedir = async (input: Row) => {
    const db = fakeCamDb({}, 41, { cam_indicadores: IND });
    const r = await runTool(db as never, "indicadores_camaras", input, 7, { role: "admin" }) as Row;
    return { r, args: db.rpcCalls[0]?.args };
  };
  eq((await pedir({ desde: "", hasta: "", camara: "" })).args, { p_desde: null, p_hasta: null }, "sin días: los últimos 7");
  const sabado = diaTurno((new Date(diaTurno(0) + "T12:00:00Z").getUTCDay() - 6 + 7) % 7);
  eq((await pedir({ desde: "el sábado", hasta: "", camara: "" })).args, { p_desde: sabado, p_hasta: sabado }, "«el sábado» es el último sábado");
  eq((await pedir({ desde: "2026-12-01", hasta: "hoy", camara: "" })).args, { p_desde: "2026-12-01", p_hasta: diaTurno(0) }, "una fecha y hoy");
  const malo = await pedir({ desde: "2026-02-30", hasta: "", camara: "" });
  assert(/No entendí el día «2026-02-30»/.test(String(malo.r.error)) && !malo.args, "una fecha que no existe se pregunta, sin consultar");
  eq(((await pedir({ desde: "", hasta: "", camara: "salón" })).r.camaras as Row[]).map((c) => c.camara), ["Edo", "Tokio"], "«salón» son las dos cámaras del salón");
  eq(((await pedir({ desde: "", hasta: "", camara: "pase" })).r.camaras as Row[]).map((c) => c.camara), ["Cocina"], "«pase» es la cocina");
  const otra = await pedir({ desde: "", hasta: "", camara: "terraza" });
  eq([/No encontré la cámara «terraza»/.test(String(otra.r.error)), otra.r.camaras], [true, ["Edo", "Tokio", "Cocina"]], "una cámara que no existe: dice cuáles hay");
});

Deno.test("indicadores_camaras: sin lecturas lo dice, con la revisión automática de cada cámara", async () => {
  const vacio = { ...IND, lecturas: 0, camaras: IND.camaras.map((c) => ({ ...c, lecturas: 0, horas: [], mas_lleno: null, mas_esperando: null })), sin_cuenta: [], sin_cuenta_total: 0 };
  const db = fakeCamDb({}, 41, { cam_indicadores: vacio });
  const r = await runTool(db as never, "indicadores_camaras", { desde: "", hasta: "", camara: "" }, 7, { role: "dueño" }) as Row;
  assert(/No hay números de esas cámaras/.test(String(r.mensaje)), "lo dice");
  eq(r.camaras, [{ camara: "Edo", revision_automatica: "apagada" }, { camara: "Tokio", revision_automatica: "cada 30 min" }, { camara: "Cocina", revision_automatica: "apagada" }],
    "y cómo está la revisión de cada una");
});
