import { getDb, getEnv } from "@/lib/db";
import { isFreshWebhook, verifyLinearSignature } from "@/lib/linear/map";
import { syncLinear } from "@/lib/linear/sync";

/**
 * Webhook de Linear (spec técnico 12). Verifica la firma y la frescura, y
 * dispara la reconciliación (si no hubo otra en los últimos 30 segundos).
 * No devuelve datos.
 */
export async function POST(req: Request) {
  const env = (await getEnv()) as unknown as { LINEAR_API_KEY?: string; LINEAR_WEBHOOK_SECRET?: string };
  const body = await req.text();
  if (!env.LINEAR_WEBHOOK_SECRET || !(await verifyLinearSignature(body, req.headers.get("linear-signature"), env.LINEAR_WEBHOOK_SECRET))) {
    return new Response("Firma inválida", { status: 401 });
  }
  let payload: { webhookTimestamp?: unknown };
  try {
    payload = JSON.parse(body);
  } catch {
    return new Response("Cuerpo inválido", { status: 400 });
  }
  if (!isFreshWebhook(payload.webhookTimestamp, Date.now())) return new Response("Webhook vencido", { status: 401 });

  const db = await getDb();
  const state = await db.prepare("SELECT last_sync_at FROM linear_sync_state WHERE key = 'linear'").first<{ last_sync_at: string | null }>();
  if (state?.last_sync_at && Date.now() - Date.parse(state.last_sync_at) < 30_000) return Response.json({ ok: true, skipped: true });
  const result = await syncLinear(db, env.LINEAR_API_KEY);
  return Response.json({ ok: result.ok });
}
