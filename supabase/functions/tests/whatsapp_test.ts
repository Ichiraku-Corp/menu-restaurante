// Pruebas de la función whatsapp. Meta va simulada; la base de datos es la de pruebas de verdad
// (la crea supabase/pruebas/correr.sh), así que se prueba la conversación completa contra el SQL real.
// Ejecutar:  PGHOST=localhost PGUSER=postgres PGPASSWORD=… deno test -A supabase/functions/tests/whatsapp_test.ts
// Sin PGHOST solo corren las pruebas que no usan base de datos.
import postgres from "npm:postgres@3.4.7";
import { aplicarPerfil, Bot, type Db, esFactura, extension, facturaDelDueno, flushOutbox, guardarArchivoDueno, handler, hoursText, metaError, openDays, parseWebhook, resumenSalud, SITIO, slotsFor, STICKER_SALUDO, verifySignature, type Wa } from "../whatsapp/index.ts";

function assert(cond: unknown, msg: string) { if (!cond) throw new Error(msg); }
function eq(a: unknown, b: unknown, msg: string) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); }

async function sign(raw: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return "sha256=" + [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------------------------------------------------------------- Sin base de datos
Deno.test("factura por WhatsApp: solo las fotos del dueño que dicen «factura», «compra» o «nota de entrega»", async () => {
  assert(esFactura("Factura") && esFactura("la factura de hoy") && esFactura("compra del mercado") && esFactura("Nota de entrega 55"), "con la palabra, sí");
  assert(!esFactura("") && !esFactura(undefined) && !esFactura("mira esto") && !esFactura("refactura"), "sin la palabra (o dentro de otra), no");
  // (16/12) la palabra suelta: «comprar», «compraste» o «facturación» no son una factura; el plural, sí
  assert(!esFactura("No me deja comprar la foto de equipo. Recuerda que si no hay espacio en el lugar de los potenciadores, pasa al inventario.")
    && !esFactura("¿lo compraste?") && !esFactura("la facturación del mes") && !esFactura("COMPRADO"), "«comprar» y parecidas, no");
  assert(esFactura("Facturas de hoy") && esFactura("compras del mercado") && esFactura("COMPRA") && esFactura("notas de entrega") && esFactura("factura."),
    "el plural y con mayúsculas o un punto pegado, sí");
  const llamadas: string[] = [], leidas: string[] = [];
  const conDueno = (dueno: boolean): Db => ({ rpc: (fn: string) => { llamadas.push(fn);
    return Promise.resolve(fn === "wa_ingest" ? { data: { conversation_id: 2, bot_paused: dueno, dueno }, error: null } : { data: null, error: null }); } });
  const wa = { markRead: () => Promise.resolve() } as unknown as Wa;
  const foto = { id: "wamid.1", from: "584120000000", name: "E", type: "image", text: "factura", imageId: "123456789" };
  await new Bot(conDueno(true), wa, { bot_active: true }, new Date(), { alFactura: (id) => { leidas.push(id); return Promise.resolve(); } }).handle(foto);
  eq(leidas, ["123456789"], "la foto del dueño con «factura» se manda a leer");
  await new Bot(conDueno(true), wa, { bot_active: true }, new Date(), { alFactura: (id) => { leidas.push(id); return Promise.resolve(); } }).handle({ ...foto, id: "wamid.2", text: "mira esto" });
  await new Bot(conDueno(false), wa, { bot_active: false }, new Date(), { alFactura: (id) => { leidas.push(id); return Promise.resolve(); } }).handle({ ...foto, id: "wamid.3" });
  eq(leidas, ["123456789"], "sin la palabra, o de un cliente, no se lee como factura");
});

Deno.test("factura por WhatsApp: baja la foto, la guarda en «facturas», la hace leer y le contesta a Edgar", async () => {
  const env = { WHATSAPP_TOKEN: "t", SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "srv" };
  const pedidos: { url: string; init?: RequestInit }[] = [];
  const respuesta = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
  let lectura: () => Response = () => respuesta({ id: 41, lineas: 3, dudas: "", proveedor: "Distribuidora Prueba", numero: "000123", moneda: "Bs", total: 11400 });
  const f = ((url: string | URL | Request, init?: RequestInit) => {
    const u = String(url); pedidos.push({ url: u, init });
    if (u.endsWith("/123456789")) return Promise.resolve(respuesta({ url: "https://lookaside.fbsbx.com/img", mime_type: "image/jpeg" }));
    if (u === "https://lookaside.fbsbx.com/img") return Promise.resolve(new Response(new Uint8Array([0xff, 0xd8, 0xff, 1, 2]), { headers: { "content-type": "image/jpeg" } }));
    if (u.endsWith("/functions/v1/factura")) return Promise.resolve(lectura());
    return Promise.resolve(new Response("no", { status: 404 }));
  }) as typeof fetch;
  const textos: string[] = [], subidas: string[] = [];
  const db = { rpc: (fn: string, a?: Record<string, unknown>) => { if (fn === "wa_dueno_enviar") textos.push(String(a?.p_texto)); return Promise.resolve({ data: null, error: null }); },
    storage: { from: (b: string) => ({ upload: (p: string) => { subidas.push(b + ":" + p); return Promise.resolve({ error: null }); } }) } };
  const t = await facturaDelDueno(env, db, "123456789", f, new Date("2026-12-07T02:00:00Z"));
  assert(/^facturas:2026-12\/[0-9a-f]{32}\.jpg$/.test(subidas[0] ?? ""), "la foto se guarda con la ruta que acepta la base (mes de Caracas): " + subidas[0]);
  const lec = pedidos.find((p) => p.url.endsWith("/functions/v1/factura"))!;
  eq(JSON.parse(String(lec.init!.body)), { foto: subidas[0].slice("facturas:".length), por: "WhatsApp" }, "la lee la función «factura» con la llave de servicio");
  eq(new Headers(lec.init!.headers).get("authorization"), "Bearer srv", "con la llave de servicio");
  assert(t === textos[0] && /^🧾 Leí la factura 000123 de Distribuidora Prueba: 3 líneas · total Bs 11\.400,00\. Revísala/.test(t), "le contesta a Edgar qué leyó: " + t);
  lectura = () => respuesta({ error: "La foto no parece una factura de compra", dudas: "Es un plato" }, 422);
  const t2 = await facturaDelDueno(env, db, "123456789", f);
  assert(/^🧾 No pude leer esa foto como factura: La foto no parece una factura de compra \(Es un plato\)\. La foto quedó guardada/.test(t2), "si no se puede leer, dice por qué: " + t2);
  const t3 = await facturaDelDueno(env, db, "999", f);
  assert(/^🧾 No pude bajar la foto de WhatsApp/.test(t3), "si Meta no la da, lo dice: " + t3);
});

Deno.test("firma de Meta: válida, alterada y ausente", async () => {
  const raw = '{"entry":[]}';
  assert(await verifySignature(raw, await sign(raw, "secreto"), "secreto"), "la firma correcta pasa");
  assert(!await verifySignature(raw + " ", await sign(raw, "secreto"), "secreto"), "un cuerpo alterado no pasa");
  assert(!await verifySignature(raw, await sign(raw, "otro"), "secreto"), "otra clave no pasa");
  assert(!await verifySignature(raw, null, "secreto"), "sin firma no pasa");
  assert(!await verifySignature(raw, await sign(raw, "secreto"), ""), "sin secreto configurado no pasa nada");
});

Deno.test("verificación del webhook (GET)", async () => {
  const env = { WHATSAPP_VERIFY_TOKEN: "ramen" };
  const ok = await handler(new Request("https://x/whatsapp?hub.mode=subscribe&hub.verify_token=ramen&hub.challenge=123"), env, { db: {} as Db, wa: {} as Wa });
  eq([ok.status, await ok.text()], [200, "123"], "con el token correcto devuelve el desafío");
  const bad = await handler(new Request("https://x/whatsapp?hub.mode=subscribe&hub.verify_token=otro&hub.challenge=123"), env, { db: {} as Db, wa: {} as Wa });
  eq(bad.status, 403, "con otro token se rechaza");
  await bad.body?.cancel();
});

Deno.test("POST con firma falsa se rechaza sin tocar la base", async () => {
  const db: Db = { rpc: () => { throw new Error("no debía llamar a la base"); } };
  const res = await handler(new Request("https://x/whatsapp", { method: "POST", body: "{}", headers: { "x-hub-signature-256": "sha256=00" } }),
    { WHATSAPP_APP_SECRET: "s" }, { db, wa: {} as Wa });
  eq(res.status, 401, "firma no válida");
  await res.body?.cancel();
});

Deno.test("enviar la cola se puede pedir sin sesión (solo hace salir lo pendiente); lo demás pide sesión de caja", async () => {
  const llamadas: string[] = [];
  const db: Db = { rpc: (fn: string) => { llamadas.push(fn); return Promise.resolve({ data: [], error: null }); } };
  const res = await handler(new Request("https://x/whatsapp", { method: "POST", body: '{"action":"flush"}' }), {}, { db, wa: {} as Wa, staffOk: false });
  eq([res.status, await res.json(), llamadas], [200, { sent: 0, failed: 0 }, ["wa_outbox_next"]], "la cola sale sin sesión y no se toca nada más");
  const otra = await handler(new Request("https://x/whatsapp", { method: "POST", body: '{"action":"otra"}' }), {}, { db, wa: {} as Wa, staffOk: false });
  eq(otra.status, 403, "otra acción sin sesión se rechaza");
  await otra.body?.cancel();
  const rara = await handler(new Request("https://x/whatsapp", { method: "POST", body: "{no es json" }), {}, { db, wa: {} as Wa, staffOk: false });
  eq(rara.status, 400, "un cuerpo que no es JSON se rechaza");
  await rara.body?.cancel();
});

Deno.test("perfil del WhatsApp: sube la foto del sitio a Meta y la pone; no repite lo ya puesto ni trae fotos de otro lado", async () => {
  let estado: Record<string, unknown> = { foto: "assets/nex/perfil-whatsapp.jpg", info: "Nex · supervisora", aplicado: {} };
  const guardado: unknown[] = [];
  const db: Db = { rpc: (fn: string, a?: Record<string, unknown>) => {
    if (fn === "wa_perfil") return Promise.resolve({ data: estado, error: null });
    if (fn === "wa_perfil_hecho") { guardado.push(a?.p_aplicado); estado = { ...estado, aplicado: a?.p_aplicado }; }
    return Promise.resolve({ data: null, error: null });
  } };
  const llamadas: { url: string; init?: RequestInit }[] = [];
  const f = ((u: string | URL | Request, init?: RequestInit) => {
    const url = String(u); llamadas.push({ url, init });
    if (url === SITIO + "assets/nex/perfil-whatsapp.jpg") return Promise.resolve(new Response(new Uint8Array([1, 2, 3, 4])));
    if (url.includes("/1677345090710756/uploads?")) return Promise.resolve(new Response(JSON.stringify({ id: "upload:abc?sig=xyz" })));
    if (url.endsWith("/upload:abc?sig=xyz")) return Promise.resolve(new Response(JSON.stringify({ h: "2:HANDLE" })));
    if (url.endsWith("/555/whatsapp_business_profile")) return Promise.resolve(new Response(JSON.stringify({ success: true })));
    return Promise.resolve(new Response("{}", { status: 404 }));
  }) as typeof fetch;
  const env = { WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "555" };
  eq(await aplicarPerfil(db, env, f), { ok: true, foto: true, info: true }, "sube la foto y pone la «Info»");
  const perfil = llamadas.find((x) => x.url.endsWith("/whatsapp_business_profile"));
  eq(JSON.parse(String(perfil?.init?.body)), { messaging_product: "whatsapp", profile_picture_handle: "2:HANDLE", about: "Nex · supervisora" }, "con el «handle» de la subida");
  assert(llamadas.some((x) => x.url.includes("file_length=4") && x.url.includes("file_type=image/jpeg")), "la subida dice el tamaño y el tipo");
  eq(guardado, [{ foto: "assets/nex/perfil-whatsapp.jpg", info: "Nex · supervisora" }], "anota lo que quedó puesto");
  const n = llamadas.length;
  eq(await aplicarPerfil(db, env, f), { ok: true, nada: true }, "si ya está puesto, no vuelve a subir nada");
  estado = { foto: "https://otro.sitio/x.jpg", info: "", aplicado: {} };
  eq((await aplicarPerfil(db, env, f)).ok, false, "una foto de otro sitio no se trae");
  estado = { foto: "assets/../secreto.jpg", info: "", aplicado: {} };
  eq((await aplicarPerfil(db, env, f)).ok, false, "ni una ruta que se sale de assets/");
  eq(llamadas.length, n, "y en esos casos no se llama a Meta ni al sitio");
});

Deno.test("lectura del webhook: texto, botón, lista, ubicación, imagen, anuncio y estados", () => {
  const body = { entry: [{ changes: [{ field: "messages", value: {
    contacts: [{ wa_id: "584141234567", profile: { name: "Naruto" } }],
    messages: [
      { from: "584141234567", id: "m1", type: "text", text: { body: "hola" }, referral: { source_id: "ad1" } },
      { from: "584141234567", id: "m2", type: "interactive", interactive: { type: "button_reply", button_reply: { id: "kind:llevar", title: "Retiro" } } },
      { from: "584141234567", id: "m3", type: "interactive", interactive: { type: "list_reply", list_reply: { id: "zone:3", title: "Centro" } } },
      { from: "584141234567", id: "m4", type: "location", location: { latitude: 10.1, longitude: -67.9 } },
      { from: "584141234567", id: "m5", type: "image", image: { id: "img1", caption: "pago" } },
    ],
    statuses: [{ id: "out1", status: "failed", errors: [{ title: "Re-engagement" }] },
      { id: "out2", status: "failed", errors: [{ code: 131049, title: "Not delivered", message: "Not delivered", error_data: { details: "Message not delivered to maintain healthy ecosystem engagement." } }] }],
  } }] }] };
  const { messages: m, statuses: s } = parseWebhook(body);
  eq(m.map((x) => x.replyId ?? x.text ?? x.imageId ?? null), ["hola", "kind:llevar", "zone:3", null, "pago"], "contenidos");
  eq([m[0].name, m[0].referral.source_id, m[3].location?.latitude, m[4].imageId], ["Naruto", "ad1", 10.1, "img1"], "datos extra");
  eq(s, [{ id: "out1", status: "failed", error: "Re-engagement" },
    { id: "out2", status: "failed", error: "Not delivered · Message not delivered to maintain healthy ecosystem engagement. [código 131049]" }], "estados, con el detalle y el código");
  eq(parseWebhook({}).messages.length, 0, "un cuerpo vacío no rompe nada");
});

Deno.test("el error de Meta se guarda completo: subcódigo, detalle y traza (14/12)", () => {
  eq(metaError({ error: { message: "(#131000) Something went wrong", type: "OAuthException", code: 131000, error_subcode: 2494010,
    error_data: { messaging_product: "whatsapp", details: "Something went wrong" }, fbtrace_id: "AbC123" } }, 400),
    "(#131000) Something went wrong · subcódigo 2494010 · Something went wrong · traza AbC123", "todo lo que da Meta");
  eq(metaError({ error: { message: "(#100) Invalid parameter" } }, 400), "(#100) Invalid parameter", "solo el mensaje");
  eq(metaError({}, 502), "HTTP 502", "sin cuerpo, el estado HTTP");
  assert(metaError({ error: { message: "x", error_data: { details: "y".repeat(900) } } }, 400).length <= 600, "como mucho 600 letras");
});

Deno.test("si Meta falla sin decir por qué, la cola anota cómo está el número (14/12)", async () => {
  eq(resumenSalud({ health_status: { can_send_message: "BLOCKED", entities: [
      { entity_type: "PHONE_NUMBER", can_send_message: "AVAILABLE" },
      { entity_type: "WABA", can_send_message: "BLOCKED", errors: [{ error_code: 141010, error_description: "The Business has not passed business verification", possible_solution: "Verify the business" }] }] },
    status: "CONNECTED", quality_rating: "GREEN" }),
    "salud: BLOCKED · WABA: BLOCKED (141010 The Business has not passed business verification Verify the business) · status CONNECTED · quality_rating GREEN", "lo que frena y el estado");
  eq(resumenSalud({ error: { message: "Invalid OAuth access token" } }), "salud: sin dato · no se pudo leer: Invalid OAuth access token", "sin permiso para leerlo");
  // deno-lint-ignore no-explicit-any
  const hechos: any[] = [];
  const db: Db = { rpc: (fn: string, args?: Record<string, unknown>) => Promise.resolve(fn === "wa_outbox_next"
    ? { data: [{ id: 1, phone: "584140000000", in_window: true, body: "hola" }, { id: 2, phone: "584140000000", in_window: true, body: "chao" }], error: null }
    : (hechos.push(args), { data: null, error: null })) };
  let preguntas = 0;
  const wa: Wa = { send: () => Promise.resolve({ error: "(#131000) Something went wrong" }), markRead: () => Promise.resolve(),
    salud: () => { preguntas++; return Promise.resolve("salud: LIMITED"); } };
  eq(await flushOutbox(db, wa), { sent: 0, failed: 2 }, "las dos fallan");
  eq(hechos.map((h) => h.p_error), ["(#131000) Something went wrong · salud: LIMITED", "(#131000) Something went wrong · salud: LIMITED"], "el error lleva la salud del número");
  assert(preguntas <= 1, "a Meta se le pregunta una sola vez");
});

Deno.test("archivos del dueño: el webhook reconoce documento, video, audio y foto (14/12)", () => {
  const body = { entry: [{ changes: [{ field: "messages", value: { contacts: [], messages: [
    { from: "584120000000", id: "w1", type: "document", document: { id: "111", mime_type: "application/pdf", filename: "menu.pdf", caption: "el menú" } },
    { from: "584120000000", id: "w2", type: "video", video: { id: "222", mime_type: "video/mp4" } },
    { from: "584120000000", id: "w3", type: "audio", audio: { id: "333", mime_type: "audio/ogg; codecs=opus" } },
    { from: "584120000000", id: "w4", type: "image", image: { id: "444", mime_type: "image/jpeg", caption: "mira" } },
  ] } }] }] };
  const { messages: m } = parseWebhook(body);
  eq(m.map((x) => [x.media?.tipo, x.media?.id, x.media?.nombre ?? null, x.text ?? null]),
    [["document", "111", "menu.pdf", "el menú"], ["video", "222", null, ""], ["audio", "333", null, ""], ["image", "444", null, "mira"]], "tipo, id, nombre y texto");
  eq(m[3].imageId, "444", "la foto sigue con su imageId (facturas y pagos)");
  eq([extension("application/pdf", "Menú final.PDF"), extension("audio/ogg; codecs=opus"), extension("video/mp4"), extension("x/raro")], ["pdf", "ogg", "mp4", "bin"], "extensiones");
});

Deno.test("archivos del dueño: lo que manda se guarda para Claude; la factura sigue su camino; lo de un cliente no se guarda", async () => {
  const guardados: string[] = [], facturas: string[] = [];
  const conDueno = (dueno: boolean): Db => ({ rpc: (fn: string) => Promise.resolve(fn === "wa_ingest"
    ? { data: { conversation_id: 2, bot_paused: dueno, dueno }, error: null } : { data: null, error: null }) });
  const wa = { markRead: () => Promise.resolve(), send: () => Promise.resolve({}) } as unknown as Wa;
  const opts = { alFactura: (id: string) => { facturas.push(id); return Promise.resolve(); }, alArchivo: (m: { id: string }) => { guardados.push(m.id); return Promise.resolve(); } };
  const doc = { id: "w1", from: "584120000000", name: "E", type: "document", text: "", media: { tipo: "document", id: "111", nombre: "menu.pdf" } };
  await new Bot(conDueno(true), wa, { bot_active: true }, new Date(), opts).handle(doc);
  await new Bot(conDueno(true), wa, { bot_active: true }, new Date(), opts).handle({ id: "w2", from: "584120000000", name: "E", type: "image", text: "factura de hoy", imageId: "444", media: { tipo: "image", id: "444" } });
  await new Bot(conDueno(false), wa, { bot_active: false }, new Date(), opts).handle({ ...doc, id: "w3" });
  eq(guardados, ["w1"], "el documento del dueño se guarda; el de un cliente no");
  eq(facturas, ["444"], "la foto con «factura» se sigue leyendo como factura");
});

Deno.test("archivos del dueño: se bajan de Meta y quedan en «whatsapp-dueno»/entrada con su ruta anotada", async () => {
  const env = { WHATSAPP_TOKEN: "t" };
  const f = ((url: string | URL | Request) => {
    const u = String(url);
    if (u.endsWith("/111")) return Promise.resolve(new Response(JSON.stringify({ url: "https://lookaside.fbsbx.com/doc", mime_type: "application/pdf", file_size: 5 })));
    if (u.endsWith("/999")) return Promise.resolve(new Response(JSON.stringify({ url: "https://lookaside.fbsbx.com/big", mime_type: "video/mp4", file_size: 40 * 1024 * 1024 })));
    if (u === "https://lookaside.fbsbx.com/doc") return Promise.resolve(new Response(new Uint8Array([37, 80, 68, 70, 45])));
    return Promise.resolve(new Response("no", { status: 404 }));
  }) as typeof fetch;
  const subidas: string[] = [], anotadas: unknown[] = [];
  const db = { rpc: (fn: string, a?: Record<string, unknown>) => { if (fn === "wa_dueno_archivo") anotadas.push(a); return Promise.resolve({ data: null, error: null }); },
    storage: { from: (b: string) => ({ upload: (p: string, _b: Uint8Array, o: { contentType: string }) => { subidas.push(`${b}:${p}:${o.contentType}`); return Promise.resolve({ error: null }); } }) } };
  const msg = { id: "wamid.HBg=", from: "5841", name: "E", type: "document", media: { tipo: "document", id: "111", nombre: "menu.pdf" } };
  const ruta = await guardarArchivoDueno(env, db, msg, f, new Date("2026-12-01T02:00:00Z"));   // en Caracas aún es 30/11
  eq(ruta, "entrada/2026-11/wamidHBg.pdf", "ruta con el mes de Caracas y la extensión del nombre");
  eq(subidas, ["whatsapp-dueno:entrada/2026-11/wamidHBg.pdf:application/pdf"], "se sube al depósito privado");
  eq(anotadas, [{ p_wa_id: "wamid.HBg=", p_ruta: ruta, p_mime: "application/pdf", p_nombre: "menu.pdf" }], "y se anota en su mensaje");
  eq(await guardarArchivoDueno(env, db, { ...msg, media: { tipo: "video", id: "999" } }, f), null, "un archivo de más de 25 MB no se baja");
  eq(await guardarArchivoDueno(env, db, { ...msg, media: { tipo: "video", id: "../x" } }, f), null, "un id raro no se pide");
});

Deno.test("cola: la encuesta sale con sus botones y el archivo con un enlace firmado; sin enlace, falla con motivo (14/12)", async () => {
  const filas = [
    { id: 1, phone: "5841", in_window: true, kind: "encuesta", body: "¿Cuál?", payload: { interactive: { type: "button", body: { text: "¿Cuál?" }, action: { buttons: [] } } } },
    { id: 2, phone: "5841", in_window: true, kind: "media", body: "La pantalla", payload: { tipo: "imagen", ruta: "salida/a.png", texto: "La pantalla" } },
    { id: 3, phone: "5841", in_window: true, kind: "media", body: "[documento]", payload: { tipo: "documento", ruta: "salida/b.pdf", texto: "", nombre: "plan.pdf" } },
    { id: 4, phone: "5841", in_window: false, kind: "encuesta", body: "x", payload: { interactive: { type: "button" } } },
  ];
  // deno-lint-ignore no-explicit-any
  const hechos: any[] = [], enviados: unknown[] = [];
  const db: Db = { rpc: (fn: string, a?: Record<string, unknown>) => Promise.resolve(fn === "wa_outbox_next" ? { data: filas, error: null } : (hechos.push(a), { data: null, error: null })) };
  const wa: Wa = { send: (_to, p) => { enviados.push(p); return Promise.resolve({ id: "w" + enviados.length }); }, markRead: () => Promise.resolve() };
  eq(await flushOutbox(db, wa, { firmar: (r) => Promise.resolve("https://x.supabase.co/sign/" + r) }), { sent: 3, failed: 1 }, "tres salen y la de fuera de las 24 h no");
  eq(enviados, [
    { type: "interactive", interactive: filas[0].payload.interactive },
    { type: "image", image: { link: "https://x.supabase.co/sign/salida/a.png", caption: "La pantalla" } },
    { type: "document", document: { link: "https://x.supabase.co/sign/salida/b.pdf", filename: "plan.pdf" } },
  ], "lo que se le pide a Meta");
  assert(/24 h/.test(hechos[3].p_error), "fuera de las 24 h queda el motivo");
  hechos.length = 0; enviados.length = 0;
  eq(await flushOutbox(db, wa), { sent: 1, failed: 3 }, "sin acceso a los archivos, los archivos fallan");
  assert(/No se pudo preparar el archivo para enviarlo \(salida\/a\.png\)/.test(hechos[1].p_error), "con el motivo: " + hechos[1].p_error);
});

Deno.test("cola: el sticker sale como sticker y sin pie aunque traiga texto (Imo animado, 19/12)", async () => {
  const filas = [{ id: 1, phone: "5841", in_window: true, kind: "media", body: "[sticker]", payload: { tipo: "sticker", ruta: "salida/imo.webp", texto: "no va" } }];
  const enviados: unknown[] = [];
  const db: Db = { rpc: (fn: string) => Promise.resolve(fn === "wa_outbox_next" ? { data: filas, error: null } : { data: null, error: null }) };
  const wa: Wa = { send: (_to, p) => { enviados.push(p); return Promise.resolve({ id: "w1" }); }, markRead: () => Promise.resolve() };
  eq(await flushOutbox(db, wa, { firmar: (r) => Promise.resolve("https://x.supabase.co/sign/" + r) }), { sent: 1, failed: 0 }, "sale");
  eq(enviados, [{ type: "sticker", sticker: { link: "https://x.supabase.co/sign/salida/imo.webp" } }], "WhatsApp no acepta pie en un sticker");
});

Deno.test("saludo del bot: Imo animado sale antes del menú; si falla, el menú sale igual (Edgar, 19/12)", async () => {
  const imo = { type: "sticker", sticker: { link: SITIO + STICKER_SALUDO } };
  const db = (log: unknown[]): Db => ({ rpc: (fn, args) => {
    if (fn === "wa_log_out") log.push([args?.p_type, args?.p_body, args?.p_ok]);
    return Promise.resolve(fn === "wa_ingest" ? { data: { conversation_id: 1, duplicate: false, bot_paused: false }, error: null }
      : fn === "wa_state" ? { data: { draft: null, step: "" }, error: null } : { data: null, error: null });
  } });
  const hola = (n: string) => ({ from: "584140000000", name: "Sakura Haruno", id: "saludo." + n, type: "text", text: "hola" });

  // Normal: el sticker y después el menú, los dos guardados en la conversación
  const sent: P[] = [], log: unknown[] = [];
  const wa: Wa = { send: (_to, p) => { sent.push(p); return Promise.resolve({ id: "w" + sent.length }); }, markRead: () => Promise.resolve() };
  await new Bot(db(log), wa, { bot_active: true, open_now: true }).handle(hola("1"));
  eq(sent[0], imo, "primero Imo, con el enlace del sitio");
  assert(sent.length === 2 && body(sent[1]).startsWith("¡Irasshaimase, Sakura! 🍜") && ids(sent[1]).includes("menu:pedir"), "después el saludo con el menú");
  eq(log, [["sticker", "[sticker]", true], ["interactive", body(sent[1]), true]], "los dos quedan en la conversación");

  // Meta rechaza el sticker: queda anotado con error y el menú sale igual
  const sent2: P[] = [], log2: unknown[] = [];
  const wa2: Wa = { send: (_to, p) => { sent2.push(p); return Promise.resolve(p.type === "sticker" ? { error: "(#131053) Media upload error" } : { id: "w" }); },
    markRead: () => Promise.resolve() };
  await new Bot(db(log2), wa2, { bot_active: true, open_now: true }).handle(hola("2"));
  assert(sent2.length === 2 && ids(sent2[1]).includes("menu:pedir"), "el menú sale aunque Meta rechace el sticker");
  eq((log2[0] as unknown[])[2], false, "el sticker rechazado queda anotado con error");

  // La red se cae al mandar el sticker: el menú sale igual
  const sent3: P[] = [];
  const wa3: Wa = { send: (_to, p) => { if (p.type === "sticker") return Promise.reject(new Error("fetch failed")); sent3.push(p); return Promise.resolve({ id: "w" }); },
    markRead: () => Promise.resolve() };
  await new Bot(db([]), wa3, { bot_active: true, open_now: true }).handle(hola("3"));
  assert(sent3.length === 1 && ids(sent3[0]).includes("menu:pedir"), "el menú sale aunque el sticker no se pueda mandar");

  // Con el bot apagado, o si una persona atiende, no sale nada
  const sent4: P[] = [];
  const wa4: Wa = { send: (_to, p) => { sent4.push(p); return Promise.resolve({ id: "w" }); }, markRead: () => Promise.resolve() };
  await new Bot(db([]), wa4, { bot_active: false, open_now: true }).handle(hola("4"));
  eq(sent4.length, 0, "bot apagado: sin sticker ni menú");
});

Deno.test("sticker del saludo: el archivo del sitio es un WebP animado de 512 × 512 y hasta 500 KB (lo que pide WhatsApp)", async () => {
  const b = await Deno.readFile(new URL("../../../" + STICKER_SALUDO, import.meta.url));
  const txt = (i: number, n: number) => new TextDecoder().decode(b.slice(i, i + n));
  eq([txt(0, 4), txt(8, 4), txt(12, 4)], ["RIFF", "WEBP", "VP8X"], "WebP extendido");
  const ancho = 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), alto = 1 + (b[27] | (b[28] << 8) | (b[29] << 16));
  eq([ancho, alto], [512, 512], "512 × 512");
  assert((b[20] & 0x02) !== 0 && (b[20] & 0x10) !== 0, "animado y con transparencia");
  assert(b.length <= 500 * 1024, `pesa ${b.length} bytes (máximo 500 KB)`);
});

Deno.test("un fallo interno de la base no se le muestra al cliente; una regla del negocio sí", async () => {
  for (const [dbError, expected] of [["permission denied for table wa_orders", "problema técnico"], ["El pedido mínimo para delivery es Ref 10", "mínimo"]]) {
    const sent: string[] = [];
    const db: Db = { rpc: (fn) => Promise.resolve(fn === "wa_ingest" ? { data: { conversation_id: 1, duplicate: false }, error: null }
      : fn === "wa_state" ? { data: { draft: null, step: "" }, error: null }
      : fn === "wa_order_from_cart" ? { data: null, error: { message: dbError } } : { data: null, error: null }) };
    const wa: Wa = { send: (_to, p) => { sent.push(JSON.stringify(p)); return Promise.resolve({ id: "x" }); }, markRead: () => Promise.resolve() };
    await new Bot(db, wa, { bot_active: true, open_now: true }).handle({ from: "584140000000", name: "", id: "e" + expected, type: "text", text: "pedido AB2CD" });
    assert(sent.some((s) => s.includes(expected)) && !sent.some((s) => s.includes("permission denied")), `error «${dbError}»`);
  }
});

Deno.test("captura del pago: caja la ve; ids raros o archivos que no son imagen, no", async () => {
  const calls: string[] = [];
  const f = ((u: string) => {
    calls.push(String(u));
    if (String(u).includes("graph.facebook.com/v23.0/1234567")) return Promise.resolve(new Response(JSON.stringify({ url: "https://lookaside/x", mime_type: "image/jpeg" })));
    if (String(u).includes("graph.facebook.com/v23.0/7654321")) return Promise.resolve(new Response(JSON.stringify({ url: "https://lookaside/y", mime_type: "application/pdf" })));
    return Promise.resolve(new Response(new Uint8Array([1, 2, 3])));
  }) as typeof fetch;
  const call = (b: unknown, staffOk = true) => handler(new Request("https://x/whatsapp", { method: "POST", body: JSON.stringify(b) }),
    { WHATSAPP_TOKEN: "t" }, { db: {} as Db, wa: {} as Wa, staffOk, fetch: f });
  const ok = await call({ action: "media", id: "1234567" });
  eq([ok.status, ok.headers.get("content-type"), [...new Uint8Array(await ok.arrayBuffer())]], [200, "image/jpeg", [1, 2, 3]], "la imagen llega a caja");
  const pdf = await call({ action: "media", id: "7654321" }); await pdf.body?.cancel();
  eq(pdf.status, 404, "solo imágenes");
  const bad = await call({ action: "media", id: "../me" }); await bad.body?.cancel();
  eq(bad.status, 400, "un id raro no llega a Meta");
  const anon = await call({ action: "media", id: "1234567" }, false); await anon.body?.cancel();
  eq(anon.status, 403, "sin sesión de caja, nada");
  assert(!calls.some((u) => u.includes("../me")), "nunca se pidió el id raro");
});

const HOURS = { "0": ["11:30", "20:30"], "1": ["12:30", "21:30"], "2": ["11:30", "20:30"], "3": ["11:30", "20:30"],
  "4": ["11:30", "20:30"], "5": ["11:30", "20:30"], "6": ["11:30", "20:30"] } as Record<string, [string, string]>;

Deno.test("horario de Ichiraku: días abiertos y horas para elegir", () => {
  eq(hoursText(HOURS), "Lunes: 12:30 a 21:30\nMartes a domingo: 11:30 a 20:30", "texto del horario");
  // Miércoles 11 nov 2026, 22:00 en Caracas (02:00 UTC del jueves): hoy ya cerró
  const night = new Date("2026-11-12T02:00:00Z");
  const days = openDays(HOURS, night, 3);
  eq(days.map((d) => d.date), ["2026-11-12", "2026-11-13", "2026-11-14"], "de noche, el primer día es mañana");
  eq(slotsFor(days[0], night, 60, 60).slice(0, 2).map((s) => s.iso), ["2026-11-12T11:30:00-04:00", "2026-11-12T12:30:00-04:00"], "desde que abre");
  // Lunes 16 nov, 13:10 en Caracas: hoy abierto hasta las 21:30
  const monday = new Date("2026-11-16T17:10:00Z");
  const today = openDays(HOURS, monday, 1)[0];
  assert(today.today && today.dow === 1, "el lunes al mediodía, hoy cuenta");
  eq(slotsFor(today, monday, 30, 30)[0].label, "14:00", "la primera hora de hoy deja al menos 30 min para preparar");
  eq(slotsFor(today, monday, 30, 30).length, 10, "una lista de WhatsApp tiene máximo 10 opciones");
});

// ---------------------------------------------------------------- Con la base de datos de pruebas
const PG = Deno.env.get("PGHOST");
const sql = PG ? postgres({ host: PG, port: Number(Deno.env.get("PGPORT") ?? 5432), user: Deno.env.get("PGUSER") ?? "postgres",
  password: Deno.env.get("PGPASSWORD") ?? "", database: Deno.env.get("PRUEBAS_DB") ?? "ichiraku_pruebas", onnotice: () => {} }) : null;

/** Llama a las funciones SQL como lo hace supabase-js (rpc con argumentos con nombre). */
function lit(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (typeof v === "object") return `'${JSON.stringify(v).replaceAll("'", "''")}'::jsonb`;
  return `'${String(v).replaceAll("'", "''")}'`;
}
const realDb: Db = {
  async rpc(fn, args = {}) {
    try {
      const params = Object.entries(args).map(([k, v]) => `${k} => ${lit(v)}`).join(", ");
      const rows = await sql!.unsafe(`select public.${fn}(${params}) as r`);
      return { data: rows[0]?.r ?? null, error: null };
    } catch (e) {
      return { data: null, error: { message: String((e as Error).message) } };
    }
  },
};

function fakeWa() {
  const sent: { to: string; p: Record<string, unknown> }[] = [];
  let n = 0;
  const wa: Wa = { send(to, p) { sent.push({ to, p }); return Promise.resolve({ id: `wamid.out.${Date.now()}.${++n}` }); }, markRead: () => Promise.resolve() };
  return { wa, sent };
}
// deno-lint-ignore no-explicit-any
type P = any;
const last = (sent: { p: P }[]) => sent[sent.length - 1].p;
const ids = (p: P): string[] => p.interactive?.action?.buttons?.map((b: P) => b.reply.id) ?? p.interactive?.action?.sections?.[0]?.rows?.map((r: P) => r.id) ?? [];
const body = (p: P): string => p.text?.body ?? p.interactive?.body?.text ?? "";
type InMsg = Parameters<Bot["handle"]>[0];

Deno.test({ name: "conversación completa: carta → delivery → pago → caja recibe el pedido", ignore: !sql, sanitizeResources: false, sanitizeOps: false, async fn() {
  const phone = "58412" + String(Date.now()).slice(-7);
  await sql!`update public.wa_settings set hours = ${sql!.json({ "0": ["00:00", "23:59"], "1": ["00:00", "23:59"], "2": ["00:00", "23:59"],
    "3": ["00:00", "23:59"], "4": ["00:00", "23:59"], "5": ["00:00", "23:59"], "6": ["00:00", "23:59"] })}, payment_info = 'Pago móvil: Banco X, 0414-0000000, J-000'`;
  await sql!`update public.dishes set available = true where name in ('Pollo Kobayashi', 'Gyozas')`;
  const [{ id: zone }] = await sql!`insert into public.wa_zones (name, fee) values ('Zona prueba bot', 3) returning id`;
  const [{ k }] = await sql!`select id as k from public.dishes where name = 'Pollo Kobayashi'`;
  const [{ g }] = await sql!`select id as g from public.dishes where name = 'Gyozas'`;
  const { data: cart } = await realDb.rpc("wa_cart_create", { p_items: [{ dish_id: Number(k), variant: "Gr", qty: 1 }, { dish_id: Number(g), qty: 1 }] });

  const { wa, sent } = fakeWa();
  const { data: ctx } = await realDb.rpc("wa_context", {});
  const bot = new Bot(realDb, wa, ctx);
  let seq = 0;
  const say = (m: Partial<InMsg>) => bot.handle({ from: phone, name: "Kakashi Hatake", id: `in.${phone}.${++seq}`, type: "text", ...m });

  await say({ text: "Hola" });
  assert(ids(last(sent)).includes("menu:pedir"), "un saludo recibe el menú con opciones");
  await say({ type: "interactive", replyId: "menu:ubicacion" });
  assert(sent.some((s) => s.p.type === "location"), "«Ubicación» manda el pin del local");

  await say({ text: `Hola, quiero hacer el pedido ${cart.code}` });
  assert(sent.some((s) => body(s.p).includes("Ref 20,00")), "el resumen muestra el total real (15 + 5)");
  eq(ids(last(sent)), ["kind:llevar", "kind:delivery"], "pregunta retiro o delivery");
  await say({ type: "interactive", replyId: "kind:delivery" });
  assert(body(last(sent)).includes("urbanización o sector"), "con muchas zonas pide escribir la urbanización");
  await say({ text: "guacara" });
  assert(ids(last(sent)).length >= 2 && body(last(sent)).includes("varias zonas"), "si hay varias parecidas, las muestra para elegir");
  await say({ text: "Marte 3000" });
  assert(ids(last(sent)).includes("kind:llevar") && ids(last(sent)).includes("menu:humano"), "si no la encuentra, ofrece retiro o una persona");
  await say({ text: "vivo en zona prueba bot, casa 4" });
  assert(sent.some((s) => body(s.p).includes("Zona prueba bot: delivery Ref 3,00")), "una sola coincidencia se toma directo y dice el precio");
  assert(body(last(sent)).includes("dirección"), "pide la dirección");
  void zone;
  await say({ text: "Calle Hokage, casa 7, frente a la academia" });
  eq(ids(last(sent)), ["name:profile"], "ofrece usar el nombre del perfil");
  await say({ type: "interactive", replyId: "name:profile" });
  eq(ids(last(sent)), ["doc:omitir"], "pide la cédula (se puede omitir)");
  await say({ text: "hola" });
  assert(body(last(sent)).includes("número de cédula"), "si escribe otra cosa, explica qué necesita");
  await say({ text: "V-20.123.456" });
  assert(!ids(last(sent)).includes("pay:efectivo") && ids(last(sent)).includes("pay:pago_movil"), "métodos de pago, sin efectivo");
  await say({ type: "interactive", replyId: "pay:pago_movil" });
  assert(body(last(sent)).includes("Banco X") && body(last(sent)).includes("Ref 23,00"), "manda los datos de pago y el total con delivery");
  await say({ text: "00123456" });
  eq(ids(last(sent)), ["order:confirm", "order:cancel"], "pide confirmar");
  assert(body(last(sent)).includes("Calle Hokage") && body(last(sent)).includes("Kakashi"), "el resumen final tiene dirección y nombre");
  await say({ type: "interactive", replyId: "order:confirm" });
  assert(body(last(sent)).includes("Recibimos tu pedido"), "confirma al cliente");

  const [o] = await sql!`select o.status, o.kind, o.delivery_fee, o.doc_id, o.payment_ref, o.customer_name
                         from public.wa_orders o join public.wa_conversations c on c.id = o.conversation_id where c.phone = ${phone}`;
  eq([o.status, o.kind, Number(o.delivery_fee), o.doc_id, o.payment_ref, o.customer_name],
     ["por_aceptar", "delivery", 3, "V20123456", "00123456", "Kakashi Hatake"], "caja recibe el pedido completo");
  const [{ n }] = await sql!`select count(*)::int as n from public.wa_messages m join public.wa_conversations c on c.id = m.conversation_id
                             where c.phone = ${phone} and m.direction = 'out'`;
  eq(n, sent.length, "cada respuesta del bot queda guardada en la conversación");

  // Meta reenvía el mismo mensaje: no se responde dos veces.
  const before = sent.length;
  await bot.handle({ from: phone, name: "Kakashi Hatake", id: `in.${phone}.1`, type: "text", text: "Hola" });
  eq(sent.length, before, "un mensaje repetido no genera respuesta");
}});

Deno.test({ name: "reglas, reservas, hablar con una persona y cola de avisos", ignore: !sql, sanitizeResources: false, sanitizeOps: false, async fn() {
  const phone = "58424" + String(Date.now()).slice(-7);
  const [{ g }] = await sql!`select id as g from public.dishes where name = 'Gyozas'`;
  const { data: cart } = await realDb.rpc("wa_cart_create", { p_items: [{ dish_id: Number(g), qty: 1 }] });
  const { wa, sent } = fakeWa();
  const { data: ctx } = await realDb.rpc("wa_context", {});
  const bot = new Bot(realDb, wa, ctx);
  let seq = 0;
  const say = (m: Partial<InMsg>) => bot.handle({ from: phone, name: "Rock Lee", id: `in.${phone}.${++seq}`, type: "text", ...m });

  // Delivery por debajo del mínimo: el error de la base llega claro al cliente.
  await say({ text: `pedido ${cart.code}` });
  await say({ type: "interactive", replyId: "kind:delivery" });
  const [{ id: zone }] = await sql!`select id from public.wa_zones where active order by id limit 1`;
  await say({ type: "interactive", replyId: `zone:${zone}` });
  await say({ text: "Avenida Konoha 1" });
  await say({ type: "interactive", replyId: "name:profile" });
  await say({ type: "interactive", replyId: "doc:omitir" });
  await say({ type: "interactive", replyId: "pay:zelle" });
  await say({ text: "ZX99" });
  await say({ type: "interactive", replyId: "order:confirm" });
  assert(sent.some((s) => body(s.p).includes("mínimo para delivery")), "explica el pedido mínimo");
  await say({ type: "interactive", replyId: "order:cancel" });
  assert(body(last(sent)).includes("cancelamos"), "puede cancelar");

  // Reserva
  await say({ type: "interactive", replyId: "menu:reservar" });
  await say({ type: "interactive", replyId: ids(last(sent))[1] });
  await say({ type: "interactive", replyId: ids(last(sent))[0] });
  await say({ type: "interactive", replyId: "res:people:mas" });
  await say({ text: "12" });
  assert(sent.some((s) => body(s.p).includes("Reserva para *12*")), "reserva de 12 personas anotada");
  const [{ people }] = await sql!`select r.people from public.wa_reservations r join public.wa_conversations c on c.id = r.conversation_id where c.phone = ${phone}`;
  eq(people, 12, "la reserva queda pendiente para caja");

  // Hablar con una persona: el bot se calla en esa conversación.
  await say({ type: "interactive", replyId: "menu:humano" });
  const before = sent.length;
  await say({ text: "¿tienen ramen vegetariano?" });
  eq(sent.length, before, "con una persona atendiendo, el bot no responde");

  // Cola de avisos: lo que deja caja sale por WhatsApp.
  const [{ conv }] = await sql!`select id as conv from public.wa_conversations where phone = ${phone}`;
  await sql!`select public.wa_queue(${conv}, 'Aviso de prueba de la caja')`;
  const r = await flushOutbox(realDb, wa);
  assert(r.sent >= 1 && sent.some((s) => s.to === phone && body(s.p) === "Aviso de prueba de la caja"), "el aviso de caja sale");
  const [{ st }] = await sql!`select status as st from public.wa_outbox where body = 'Aviso de prueba de la caja'`;
  eq(st, "enviado", "y queda marcado como enviado");
}});

Deno.test({ name: "webhook firmado de punta a punta", ignore: !sql, sanitizeResources: false, sanitizeOps: false, async fn() {
  const phone = "58416" + String(Date.now()).slice(-7);
  const { wa, sent } = fakeWa();
  const raw = JSON.stringify({ entry: [{ changes: [{ field: "messages", value: {
    contacts: [{ wa_id: phone, profile: { name: "Hinata" } }],
    messages: [{ from: phone, id: `in.${phone}.x`, type: "text", text: { body: "Buenas" } }] } }] }] });
  const res = await handler(new Request("https://x/whatsapp", { method: "POST", body: raw, headers: { "x-hub-signature-256": await sign(raw, "s3") } }),
    { WHATSAPP_APP_SECRET: "s3" }, { db: realDb, wa });
  eq(res.status, 200, "Meta recibe 200");
  await res.body?.cancel();
  assert(sent.some((s) => s.to === phone && ids(s.p).includes("menu:reservar")), "y el cliente recibe el menú");
  await sql!.end();
}});
