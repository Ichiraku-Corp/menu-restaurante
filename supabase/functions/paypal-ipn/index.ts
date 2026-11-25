// Notificaciones instantáneas de PayPal (IPN): cada pago recibido llega aquí en segundos.
// 1) Se responde 200 a PayPal de inmediato. 2) Se comprueba con PayPal que el aviso es auténtico
// («VERIFIED»). 3) Si es un pago completado, en dólares y a la cuenta del restaurante, se guarda en pos_incoming
// y se empareja con los cobros anotados a mano (misma lógica que la revisión de cada 5 minutos del puente, que queda de respaldo).
// «Auténtico» no basta (revisión del 25/11): PayPal también confirma los avisos de pagos entre otras cuentas, y alguien
// podía reenviar aquí el de un pago entre sus propias cuentas para dar por comprobado un cobro. Por eso se exige que quien
// recibe sea el restaurante (receiver_email o receiver_id) y que la moneda sea USD.
// Desplegar sin verificación de JWT: PayPal no envía token. Dirección para PayPal:
//   https://<proyecto>.supabase.co/functions/v1/paypal-ipn
// Secretos (Supabase → Edge Functions → Secrets):
//   PAYPAL_RECEIVER   correo principal de la cuenta PayPal del restaurante y/o su id de comerciante (Merchant ID, en los
//                     datos del negocio de la cuenta PayPal), separados por coma. Sin él no se guarda ningún aviso.
// Supabase ya define SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.
const VERIFY_URL = "https://ipnpb.paypal.com/cgi-bin/webscr";

type Env = Record<string, string | undefined>;

/** Por qué no se guarda un aviso que PayPal ya confirmó como auténtico (null: se guarda). */
export function motivoRechazo(f: URLSearchParams, receptor: string): string | null {
  const cuentas = receptor.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!cuentas.length) return "falta el secreto PAYPAL_RECEIVER (la cuenta PayPal del restaurante)";
  const destino = [f.get("receiver_email"), f.get("receiver_id")].map((x) => (x ?? "").trim().toLowerCase()).filter(Boolean);
  if (!destino.some((x) => cuentas.includes(x))) return "el pago no es para la cuenta del restaurante";
  if ((f.get("mc_currency") ?? "").trim().toUpperCase() !== "USD") return "la moneda no es USD";
  return null;
}

export async function handle(raw: string, env: Env = Deno.env.toObject(), fetchFn: typeof fetch = fetch) {
  const check = await fetchFn(VERIFY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Ichiraku-IPN" },
    body: "cmd=_notify-validate&" + raw,
  });
  const verdict = (await check.text()).trim();
  if (verdict !== "VERIFIED") { console.log("IPN no verificado:", verdict); return; }

  const f = new URLSearchParams(raw);
  const status = f.get("payment_status") || "";
  const gross = Number(f.get("mc_gross") || "0");
  const txn = f.get("txn_id") || "";
  if (status !== "Completed" || !(gross > 0) || !txn) { console.log("IPN ignorado:", status, gross, txn); return; }
  const no = motivoRechazo(f, env.PAYPAL_RECEIVER ?? "");
  if (no) { console.log("IPN ignorado:", no, txn); return; }

  const payer = [f.get("first_name"), f.get("last_name")].filter(Boolean).join(" ") || f.get("payer_email") || "";
  const when = Date.parse(f.get("payment_date") || "");
  const row = {
    source: "paypal", tx_id: txn, amount: gross, currency: f.get("mc_currency") || "",
    payer, note: (f.get("memo") || f.get("item_name") || "").slice(0, 120),
    received_at: new Date(isFinite(when) ? when : Date.now()).toISOString(),
  };
  const url = env.SUPABASE_URL + "/rest/v1/rpc/pos_incoming_ipn";
  const key = env.SUPABASE_SERVICE_ROLE_KEY!;
  const r = await fetchFn(url, {
    method: "POST",
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ p_row: row }),
  });
  console.log("IPN guardado:", txn, gross, r.status, await r.text());
}

if (import.meta.main) Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const raw = await req.text();
  // PayPal reintenta si no recibe 200 rápido: se responde ya y se procesa en segundo plano
  // @ts-ignore EdgeRuntime existe en Supabase
  const bg = (globalThis as any).EdgeRuntime?.waitUntil?.bind((globalThis as any).EdgeRuntime);
  const job = handle(raw).catch((e) => console.error("IPN error:", e));
  if (bg) bg(job); else await job;
  return new Response("ok");
});
