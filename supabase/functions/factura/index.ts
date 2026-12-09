// Factura: lee con la IA la foto de una factura de compra y deja la compra en borrador (Supabase Edge Function).
//
// Gestión › Inventario › «Nueva compra» sube la foto al bucket privado «facturas» (AAAA-MM/32 hex.jpg) y llama a esta
// función con su ruta. La función, con la sesión de quien llama (dueño o admin con 2FA; nadie más):
//   1) pide el catálogo de insumos y lo aprendido de cada proveedor (inv_catalogo_ia: también confirma el permiso),
//   2) baja la foto del bucket,
//   3) le pide a Claude que la lea: proveedor, RIF, número, fecha, moneda, tasa, totales y cada línea emparejada con un
//      insumo del catálogo (con cuántas unidades del insumo trae cada unidad de la factura),
//   4) guarda el borrador con inv_compra_leida. Nada se mueve hasta que Edgar revisa y confirma en Gestión.
// La función «whatsapp» también la llama (foto que Edgar manda al chat del local), con la llave de servicio del proyecto.
// Decidido por Edgar (2/12): Sonnet 5.5 (1 a 2 centavos de dólar por factura) hasta probar con facturas reales; la misma
// clave de Nex. Si Claude declina leer una foto, la API la pasa sola a otro modelo (fallbacks "default").
//
// Secretos (Supabase → Edge Functions → Secrets): ANTHROPIC_API_KEY. Supabase ya define SUPABASE_URL, SUPABASE_ANON_KEY y
// SUPABASE_SERVICE_ROLE_KEY.

import Anthropic from "npm:@anthropic-ai/sdk@1.3.0";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.118.0";

export const MODEL = "claude-sonnet-5-5";
export const RUTA_OK = /^[0-9]{4}-[0-9]{2}\/[0-9a-f]{32}\.jpg$/;   // la misma de pos_factura_ok

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// ---------------------------------------------------------------- Lo que la IA debe devolver
const numONull = { anyOf: [{ type: "number" }, { type: "null" }] };
const textoONull = { anyOf: [{ type: "string" }, { type: "null" }] };
export const ESQUEMA = {
  type: "object",
  additionalProperties: false,
  required: ["es_factura", "proveedor", "rif", "numero", "fecha", "moneda", "tasa", "subtotal", "descuento", "iva", "igtf", "total", "lineas", "dudas"],
  properties: {
    es_factura: { type: "boolean" },
    proveedor: textoONull,
    rif: textoONull,
    numero: textoONull,
    fecha: { anyOf: [{ type: "string", format: "date" }, { type: "null" }] },
    moneda: { type: "string", enum: ["Bs", "USD", "EUR"] },
    tasa: numONull,
    subtotal: numONull,
    descuento: numONull,
    iva: numONull,
    igtf: numONull,
    total: numONull,
    lineas: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["texto", "cantidad", "unidad", "precio", "iva_pct", "total", "insumo_id", "factor"],
        properties: {
          texto: { type: "string" },
          cantidad: { type: "number" },
          unidad: { type: "string" },
          precio: numONull,
          iva_pct: { type: "integer", enum: [0, 8, 16] },
          total: numONull,
          insumo_id: { anyOf: [{ type: "integer" }, { type: "null" }] },
          factor: numONull,
        },
      },
    },
    dudas: { type: "string" },
  },
} as const;

export type Catalogo = {
  insumos: { id: number; nombre: string; unidad: string; paquete: number }[];
  alias: { proveedor: string; rif: string; texto: string; insumo_id: number; factor: number; unidad: string }[];
};
export type Leida = {
  es_factura: boolean; proveedor: string | null; rif: string | null; numero: string | null; fecha: string | null;
  moneda: "Bs" | "USD" | "EUR"; tasa: number | null; subtotal: number | null; descuento: number | null; iva: number | null;
  igtf: number | null; total: number | null; dudas: string;
  lineas: { texto: string; cantidad: number; unidad: string; precio: number | null; iva_pct: number; total: number | null; insumo_id: number | null; factor: number | null }[];
};

// Instrucciones + catálogo: no cambian entre facturas (salvo lo aprendido), así que van en caché
export function instrucciones(cat: Catalogo): string {
  const insumos = cat.insumos.map((i) => `${i.id} · ${i.nombre} · ${i.unidad} · ${i.paquete}`).join("\n");
  const alias = cat.alias.length
    ? cat.alias.map((a) => `${a.proveedor || "(sin proveedor)"}${a.rif ? ` (${a.rif})` : ""} · ${a.texto} → ${a.insumo_id} · ${a.factor}`).join("\n")
    : "(todavía nada)";
  return `Lees fotos de facturas de compra de Ichiraku Ramen, un restaurante en Venezuela, y las pasas a datos para su inventario. Responde solo con el JSON del formato pedido.

# Cabecera
- es_factura: false si la foto no es una factura, nota de entrega o recibo de compra, o si no se puede leer. Entonces deja lo demás en null, las líneas vacías, y explica en «dudas».
- proveedor: el nombre o la razón social de quien vende. El restaurante es el cliente: su nombre y su RIF no son los del proveedor.
- rif: el RIF del proveedor tal como sale (por ejemplo J-12345678-9).
- numero: el número de la factura (o de la nota de entrega). Si hay un «Nº de control» aparte, usa el de la factura.
- fecha: la fecha de emisión en formato AAAA-MM-DD. Las facturas venezolanas la escriben DD/MM/AAAA.
- moneda: «Bs» si los montos están en bolívares; «USD» si están en dólares ($, USD o REF en dólares); «EUR» si están en euros. Si trae montos en dos monedas, usa la de los totales en bolívares y pon la tasa.
- tasa: los bolívares por 1 dólar impresos en la factura (tasa BCV o tipo de cambio), si aparecen; si no, null.
- subtotal: la base imponible total, sin IVA. descuento: el descuento total (0 si no hay). iva: el IVA total. igtf: el IGTF (3 % por pago en divisas) si aparece, si no 0. total: el total a pagar.
- Los montos van como números sin separadores de miles: «1.234,56» es 1234.56.

# Líneas: una por producto, en el orden de la factura
- texto: la descripción tal como sale, sin el código del producto.
- cantidad; unidad como sale (KG, UND, CAJA, PAQ, BULTO…); precio: el precio unitario sin IVA; total: el total de la línea sin IVA.
- iva_pct: 16 (alícuota general), 8 (reducida) o 0 (exento, que suele marcarse con «(E)» o «Exento»).
- insumo_id: el id del insumo del catálogo que es ese producto, o null si no estás seguro o no está en el catálogo. No inventes. Si el texto coincide con algo ya aprendido de ese proveedor, usa eso.
- factor: cuántas unidades del insumo, en la «unidad» del catálogo, trae UNA unidad de la línea. Ejemplos: insumo en «unidad» y la línea es «PAQ X 50» → 50; insumo en kg y la línea es un «SACO 25 KG» por unidad → 25; insumo en kg y la línea viene en KG → 1; insumo en kg y la línea viene en gramos → 0.001. Null si no se puede saber.
- Los subtotales, el IVA y el IGTF no son líneas. Un flete o un servicio sí va como línea, sin insumo.
- dudas: lo que no se lee bien o no cuadra, en una o dos frases para el dueño. Vacío si todo está claro.

# Catálogo de insumos (id · nombre · unidad · paquete)
${insumos}

# Lo que ya se aprendió (proveedor · texto en la factura → insumo_id · factor)
${alias}`;
}

// Tipo de imagen por sus primeros bytes (el bucket acepta JPG, PNG y WebP)
export function tipoImagen(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 12 && String.fromCharCode(...b.subarray(0, 4)) === "RIFF" && String.fromCharCode(...b.subarray(8, 12)) === "WEBP") return "image/webp";
  return null;
}
function aBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export class ErrorFactura extends Error {
  constructor(message: string, public status = 422) { super(message); }
}

// ---------------------------------------------------------------- Leer la foto
export async function leerFactura(client: Anthropic, foto: Uint8Array, cat: Catalogo) {
  const tipo = tipoImagen(foto);
  if (!tipo) throw new ErrorFactura("El archivo no es una foto (JPG, PNG o WebP)", 400);
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema: ESQUEMA as unknown as Record<string, unknown> } },
    system: [{ type: "text", text: instrucciones(cat), cache_control: { type: "ephemeral" } }],
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: tipo, data: aBase64(foto) } },
        { type: "text", text: "Lee esta factura." },
      ],
    }],
  });
  if (res.stop_reason === "refusal") {
    console.log("factura: la IA declinó", JSON.stringify(res.stop_details ?? null));
    throw new ErrorFactura("La IA no quiso leer esta foto: cárgala a mano");
  }
  if (res.stop_reason === "max_tokens") throw new ErrorFactura("La factura es demasiado larga para leerla de una vez: cárgala a mano o en dos fotos");
  const texto = res.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).pop() ?? "";
  let leida: Leida;
  try { leida = JSON.parse(texto) as Leida; } catch { throw new ErrorFactura("La IA respondió algo que no se entiende: intenta otra vez", 502); }
  if (typeof leida !== "object" || leida === null || !Array.isArray(leida.lineas)) throw new ErrorFactura("La IA respondió algo que no se entiende: intenta otra vez", 502);
  const fallback = res.content.some((b) => b.type === "fallback");
  const u = res.usage as { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };
  return {
    leida, modelo: res.model, fallback,
    uso: { entrada: u.input_tokens, salida: u.output_tokens, cache_leida: u.cache_read_input_tokens ?? 0, cache_escrita: u.cache_creation_input_tokens ?? 0 },
  };
}

// ---------------------------------------------------------------- Con qué credencial se habla con la base
// Quien llama con la llave de servicio del proyecto (la función «whatsapp») usa el cliente de servicio: en este proyecto esa
// llave es de las nuevas («sb_secret_…»), no una sesión, y la base la rechaza si va junto a la llave pública (pasó en la
// prueba en producción del 6/12). Cualquier otra llamada va con la sesión de quien llama, como siempre. La comparación es
// de tiempo constante y una llave vacía o corta nunca vale.
function igualSeguro(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < y.length; i++) d |= (x[i] ?? 0) ^ y[i];
  return d === 0;
}
export function esServicio(req: Request, env: Record<string, string | undefined>): boolean {
  const llave = env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (llave.length < 20) return false;
  const auth = req.headers.get("Authorization") ?? "";
  const dada = /^bearer /i.test(auth) ? auth.slice(7).trim() : "";
  return igualSeguro(dada, llave) || igualSeguro(req.headers.get("apikey") ?? "", llave);
}
type CrearCliente = (url: string, key: string, opts: Record<string, unknown>) => SupabaseClient;
export function clienteDb(req: Request, env: Record<string, string | undefined>, crear: CrearCliente = createClient as unknown as CrearCliente) {
  const servicio = esServicio(req, env);
  const db = servicio
    ? crear(env.SUPABASE_URL ?? "", env.SUPABASE_SERVICE_ROLE_KEY ?? "", { auth: { persistSession: false } })
    : crear(env.SUPABASE_URL ?? "", env.SUPABASE_ANON_KEY ?? "", {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }, auth: { persistSession: false },
    });
  return { db, servicio };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

// deps: para las pruebas (Claude y Supabase simulados)
export async function handler(req: Request, env = Deno.env.toObject(), deps: { anthropic?: Anthropic; db?: SupabaseClient } = {}): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  let body: { foto?: unknown; por?: unknown };
  try { body = await req.json(); } catch { return json({ error: "JSON no válido" }, 400); }
  const foto = String(body.foto ?? "");
  if (!RUTA_OK.test(foto)) return json({ error: "Falta la foto de la factura" }, 400);

  // Con la sesión de quien llama (inv_catalogo_ia y el bucket «facturas» solo dejan al dueño o admin con 2FA), o con la llave
  // de servicio si la llamada viene de la función «whatsapp»
  const { db, servicio } = deps.db ? { db: deps.db, servicio: esServicio(req, env) } : clienteDb(req, env);
  const { data: cat, error: eCat } = await db.rpc("inv_catalogo_ia");
  if (eCat || !cat) return json({ error: "Sin permiso: entra a Gestión con la verificación en dos pasos" }, 403);
  const { data: blob, error: eFoto } = await db.storage.from("facturas").download(foto);
  if (eFoto || !blob) return json({ error: "No encontré esa foto en las facturas" }, 404);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.length > 5 * 1024 * 1024) return json({ error: "La foto pesa demasiado (máximo 5 MB)" }, 400);

  // Sin la clave de Claude no se puede leer: se dice claro (Gestión y WhatsApp muestran este texto), no el error del SDK
  if (!deps.anthropic && !env.ANTHROPIC_API_KEY) {
    console.log("factura: falta el secreto ANTHROPIC_API_KEY");
    return json({ error: "Falta poner la clave de Claude (ANTHROPIC_API_KEY) en Supabase › Edge Functions › Secrets" }, 503);
  }
  const client = deps.anthropic ?? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 120_000, maxRetries: 1 });
  try {
    const r = await leerFactura(client, bytes, cat as Catalogo);
    console.log(`factura: ${foto} · ${r.modelo}${r.fallback ? " (respaldo)" : ""} · ${r.leida.lineas.length} líneas · tokens ${JSON.stringify(r.uso)}`);
    if (r.leida.es_factura === false) return json({ error: "La foto no parece una factura de compra", dudas: r.leida.dudas ?? "" }, 422);
    // «por»: de dónde vino la foto (WhatsApp), solo si llama el servicio; si no, la base anota el correo de la sesión
    const por = servicio && typeof body.por === "string" ? body.por.slice(0, 40) : "";
    const { data: id, error: eGuardar } = await db.rpc("inv_compra_leida", { p_foto: foto, p_leida: r.leida, p_por: por });
    if (eGuardar) return json({ error: eGuardar.message }, 409);
    return json({ id, lineas: r.leida.lineas.length, dudas: r.leida.dudas ?? "", modelo: r.modelo, respaldo: r.fallback, uso: r.uso,
                  proveedor: r.leida.proveedor, numero: r.leida.numero, moneda: r.leida.moneda, total: r.leida.total });
  } catch (e) {
    if (e instanceof ErrorFactura) return json({ error: e.message }, e.status);
    if (e instanceof Anthropic.APIError) return respuestaErrorIA(e);
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
}

// ---------------------------------------------------------------- Cuando Claude no lee
// El motivo exacto queda en el registro de la función (la API nunca devuelve la clave) y a Gestión y WhatsApp va un texto
// claro, sin punto final porque cada una agrega lo suyo. Se decide por el código de la API, no por su texto en inglés (puede
// cambiar), salvo la cuenta sin saldo: la API la manda como 400 con «credit balance» (lo vimos el 9/12). Lo que no tiene
// texto propio muestra el de la API, corto, para saber qué pasó sin abrir los registros.
export function respuestaErrorIA(e: InstanceType<typeof Anthropic.APIError>): Response {
  if (e instanceof Anthropic.APIConnectionTimeoutError) return json({ error: "La IA tardó demasiado: intenta otra vez", retry: true }, 504);
  if (e instanceof Anthropic.APIConnectionError) return json({ error: "No se pudo hablar con la IA: intenta otra vez", retry: true }, 504);
  const api = (e.error ?? {}) as { error?: { type?: unknown; message?: unknown; details?: unknown } };
  const tipo = String(e.type ?? api.error?.type ?? "");
  const detalle = String(api.error?.message ?? e.message ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  console.log(`factura: la IA respondió ${e.status ?? "sin código"} ${tipo}${e.requestID ? " " + e.requestID : ""}` +
    `${api.error?.details ? " " + JSON.stringify(api.error.details).slice(0, 200) : ""} · ${detalle}`);
  if (e.status === 401) return json({ error: "La clave de Claude no sirve: crea otra en Claude Console y cámbiala en Supabase › Edge Functions › Secrets" }, 500);
  if (e.status === 402 || (e.status === 400 && /credit balance/i.test(detalle))) {
    return json({ error: "La cuenta de Claude no tiene saldo: recarga en Claude Console › Facturación y vuelve a intentar" }, 402);
  }
  if (e.status === 403) return json({ error: "La clave de Claude no tiene permiso para esto: revísala en Claude Console" }, 500);
  if (e.status === 429) return json({ error: "La IA está ocupada, intenta en un minuto", retry: true }, 429);
  if (e.status === 529 || tipo === "overloaded_error") return json({ error: "La IA está saturada, intenta en unos minutos", retry: true }, 503);
  const corto = detalle.slice(0, 160).replace(/[\s.]+$/, "");
  return json({ error: `Claude no aceptó la lectura (error ${e.status ?? "sin código"}${corto ? ": " + corto : ""})` }, 502);
}

if (import.meta.main) Deno.serve((req) => handler(req));
