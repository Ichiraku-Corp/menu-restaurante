// Arreglos de seguridad de la revisión del 25/11 en las funciones (sin red: PayPal y Supabase simulados).
// Ejecutar:  deno test -A supabase/functions/tests/seguridad_test.ts
import Anthropic from "npm:@anthropic-ai/sdk@1.3.0";
import { handle, motivoRechazo } from "../paypal-ipn/index.ts";
import { handler as nex } from "../nex/index.ts";

function eq(a: unknown, b: unknown, msg: string) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); }

// ---------------------------------------------------------------- paypal-ipn: solo pagos a la cuenta del restaurante y en USD
const ENV = { PAYPAL_RECEIVER: "Pagos@Ichiraku.test, MERCH123", SUPABASE_URL: "https://base.test", SUPABASE_SERVICE_ROLE_KEY: "service" };
const aviso = (extra: Record<string, string>) => new URLSearchParams({
  payment_status: "Completed", mc_gross: "55.00", txn_id: "9XY", mc_currency: "USD", receiver_email: "pagos@ichiraku.test",
  receiver_id: "MERCH123", first_name: "Kai", payment_date: "12:00:00 Nov 25, 2026 PST", ...extra,
}).toString();

/** PayPal confirma todo aviso como auténtico; devuelve las filas que se mandaron a pos_incoming_ipn. */
async function guardados(raw: string, env: Record<string, string | undefined> = ENV) {
  const rows: Record<string, unknown>[] = [];
  const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).includes("paypal.com")) return new Response("VERIFIED");
    rows.push(JSON.parse(String(init?.body)).p_row);
    return new Response("1");
  }) as typeof fetch;
  await handle(raw, env, fakeFetch);
  return rows;
}

Deno.test("paypal-ipn: un pago a la cuenta del restaurante, en USD, se guarda", async () => {
  const rows = await guardados(aviso({}));
  eq(rows.map((r) => [r.tx_id, r.amount, r.currency]), [["9XY", 55, "USD"]], "se guarda el pago");
  eq((await guardados(aviso({ receiver_email: "otra@ichiraku.test" }))).length, 1, "también si solo coincide el id de comerciante");
  eq((await guardados(aviso({ receiver_id: "", receiver_email: "PAGOS@ichiraku.test" }))).length, 1, "o solo el correo, sin importar mayúsculas");
});

Deno.test("paypal-ipn: un aviso auténtico de un pago entre otras cuentas no comprueba nada", async () => {
  eq(await guardados(aviso({ receiver_email: "cliente@correo.test", receiver_id: "OTRA999" })), [], "pago a otra cuenta: no se guarda");
  eq(await guardados(aviso({ mc_currency: "EUR" })), [], "pago en otra moneda: no se guarda");
  eq(await guardados(aviso({}), { ...ENV, PAYPAL_RECEIVER: "" }), [], "sin el secreto PAYPAL_RECEIVER no se guarda nada");
  eq(motivoRechazo(new URLSearchParams(aviso({ receiver_email: "x@y.test", receiver_id: "" })), ENV.PAYPAL_RECEIVER),
     "el pago no es para la cuenta del restaurante", "dice por qué");
});

// ---------------------------------------------------------------- Nex: lo «solo dueño» pide los dos pasos (aal2)
Deno.test({ name: "Nex: con solo la contraseña del dueño no hace lo «solo dueño»", sanitizeResources: false, sanitizeOps: false, async fn() {
  // Supabase simulado: el token dice quién es (cocina, puente o dueño) y si la sesión tiene los dos pasos
  const server = Deno.serve({ hostname: "127.0.0.1", port: 0, onListen() {} }, (req) => {
    const path = new URL(req.url).pathname, tok = req.headers.get("authorization") ?? "";
    if (path === "/rest/v1/rpc/staff_role") return Response.json(tok.includes("cocina") ? "cocina" : tok.includes("puente") ? "impresora" : "dueño");
    if (path === "/rest/v1/rpc/can_manage") return Response.json(tok.includes("aal2"));
    if (path === "/rest/v1/cam_fotos") return Response.json([]);
    return new Response("{}", { status: 404 });
  });
  try {
    const env = { SUPABASE_URL: `http://127.0.0.1:${(server.addr as Deno.NetAddr).port}`, SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" };
    const revisar = async (tok: string) => {
      const r = await nex(new Request("https://x/nex", { method: "POST", headers: { Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ action: "revisar_foto", foto_id: 41 }) }), env);
      await r.body?.cancel();
      return r.status;
    };
    eq(await revisar("dueno-aal1"), 403, "el dueño sin los dos pasos no pide la revisión de una cámara");
    eq(await revisar("dueno-aal2"), 404, "con los dos pasos sí (pasa y busca la foto)");
    eq(await revisar("puente"), 404, "el puente sigue pidiéndola");
    eq(await revisar("cocina"), 403, "la cocina nunca");
  } finally {
    await server.shutdown();
  }
}});

Deno.test({ name: "Nex: los números de las cámaras (indicadores_camaras) piden los dos pasos, como sus cámaras", sanitizeResources: false, sanitizeOps: false, async fn() {
  let consultas = 0;
  const server = Deno.serve({ hostname: "127.0.0.1", port: 0, onListen() {} }, (req) => {
    const path = new URL(req.url).pathname, tok = req.headers.get("authorization") ?? "";
    if (path === "/rest/v1/rpc/staff_role") return Response.json(tok.includes("cocina") ? "cocina" : "dueño");
    if (path === "/rest/v1/rpc/can_manage") return Response.json(tok.includes("aal2"));
    if (path === "/rest/v1/rpc/cam_indicadores") {
      consultas++;
      return Response.json({ hoy: "2026-12-30", desde: "2026-12-29", hasta: "2026-12-29", camaras: [{ nombre: "Tokio", area: "salon", revisar_cada_min: null, mesas_total: 8,
        lecturas: 3, veces_sin_cuenta: 0, horas: [{ hora: 13, lecturas: 3, mesas_ocupadas: 7.5 }], mas_lleno: { dia: "2026-12-29", hora: "13:20", mesas_ocupadas: 8 }, mas_esperando: null }],
        sin_cuenta: [], sin_cuenta_total: 0 });
    }
    return new Response("{}", { status: 404 });
  });
  try {
    const env = { SUPABASE_URL: `http://127.0.0.1:${(server.addr as Deno.NetAddr).port}`, SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" };
    // Claude simulado: pide la herramienta y después responde; se guarda lo que la herramienta le devolvió
    const preguntar = async (tok: string) => {
      const bodies: { messages: { content: { type: string; content?: string }[] }[] }[] = [];
      const fetchFn = (async (_u: string | URL | Request, init?: RequestInit) => {
        bodies.push(JSON.parse(String(init!.body)));
        const msg = bodies.length === 1
          ? { stop_reason: "tool_use", content: [{ type: "tool_use", id: "tu_1", name: "indicadores_camaras", input: { desde: "ayer", hasta: "", camara: "Tokio" } }] }
          : { stop_reason: "end_turn", content: [{ type: "text", text: "Listo." }] };
        return Response.json({ id: "m", type: "message", role: "assistant", model: "modelo-de-prueba", usage: { input_tokens: 1, output_tokens: 1 }, stop_sequence: null, ...msg });
      }) as typeof fetch;
      const r = await nex(new Request("https://x/nex", { method: "POST", headers: { Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ messages: [{ role: "user", content: "[Habla: el dueño] ¿a qué hora se llenó Tokio ayer?" }] }) }), env,
        new Anthropic({ apiKey: "test", fetch: fetchFn, maxRetries: 0 }));
      await r.body?.cancel();
      const ult = bodies[1].messages[bodies[1].messages.length - 1];
      return String(ult.content.find((b) => b.type === "tool_result")?.content ?? "");
    };
    const antes = consultas;
    eq(/solo el dueño/.test(await preguntar("dueno-aal1")), true, "el dueño sin los dos pasos no ve los números");
    eq(/solo el dueño/.test(await preguntar("cocina")), true, "la cocina tampoco");
    eq(consultas, antes, "y la base ni se consulta");
    const conDosPasos = await preguntar("dueno-aal2");
    eq([consultas - antes, /"camara":"Tokio"/.test(conDosPasos) && /"hora":"13:20"/.test(conDosPasos)], [1, true], "con los dos pasos sí: a qué hora se llenó Tokio");
  } finally {
    await server.shutdown();
  }
}});
