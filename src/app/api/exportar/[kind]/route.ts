import { getSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { toCsv } from "@/lib/export/csv";
import { todayCordoba } from "@/lib/time";

/**
 * Respaldo y exportación (spec técnico 9 y 13), solo admin. Los archivos tienen
 * datos personales: se descargan, no se guardan en ningún lado.
 */

const LEAD_COLUMNS = [
  "id", "company", "contact_name", "role", "phone", "email", "industry_key", "origin_key", "origin_detail", "pain", "notes",
  "stage_key", "status", "paused_until", "lost_reason", "value_amount", "value_currency", "probability", "next_action_date",
  "next_action_text", "priority", "tags", "address", "maps_url", "scrappy_score", "scrappy_rating", "scrappy_reviews",
  "external_id", "last_interaction_at", "anonymized_at", "created_at", "updated_at", "disabled_at",
];
const INTERACTION_COLUMNS = ["id", "lead_id", "at", "type", "summary", "created_at", "disabled_at"];

function download(body: string, filename: string, type: string) {
  return new Response(body, {
    headers: {
      "content-type": type,
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
}

export async function GET(_req: Request, ctx: RouteContext<"/api/exportar/[kind]">) {
  const session = await getSession();
  if (session.status !== "ok" || session.user.role !== "admin") return new Response("Solo el administrador", { status: 403 });
  const { kind } = await ctx.params;
  const db = await getDb();
  const stamp = todayCordoba();

  if (kind === "leads") {
    const { results } = await db.prepare(`SELECT ${LEAD_COLUMNS.join(", ")} FROM leads ORDER BY created_at`).all<Record<string, unknown>>();
    return download(toCsv(LEAD_COLUMNS, results), `manager-leads-${stamp}.csv`, "text/csv; charset=utf-8");
  }
  if (kind === "interacciones") {
    const { results } = await db.prepare(`SELECT ${INTERACTION_COLUMNS.join(", ")} FROM interactions ORDER BY at`).all<Record<string, unknown>>();
    return download(toCsv(INTERACTION_COLUMNS, results), `manager-interacciones-${stamp}.csv`, "text/csv; charset=utf-8");
  }
  if (kind === "dash") {
    const [objectives, keyResults, krUpdates, notes, pinned, settings, stageHistory] = await db.batch([
      db.prepare("SELECT * FROM objectives ORDER BY quarter, sort"),
      db.prepare("SELECT * FROM key_results ORDER BY objective_id, sort"),
      db.prepare("SELECT * FROM kr_updates ORDER BY at"),
      db.prepare("SELECT * FROM weekly_notes ORDER BY week_start"),
      db.prepare("SELECT * FROM pinned_metrics ORDER BY sort"),
      db.prepare("SELECT * FROM settings ORDER BY key"),
      db.prepare("SELECT * FROM lead_stage_history ORDER BY at"),
    ]);
    const body = {
      exported_at: new Date().toISOString(),
      objectives: objectives.results,
      key_results: keyResults.results,
      kr_updates: krUpdates.results,
      weekly_notes: notes.results,
      pinned_metrics: pinned.results,
      settings: settings.results,
      lead_stage_history: stageHistory.results,
    };
    return download(JSON.stringify(body, null, 2), `manager-dash-${stamp}.json`, "application/json; charset=utf-8");
  }
  return new Response("No existe", { status: 404 });
}
