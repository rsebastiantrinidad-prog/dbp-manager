import "server-only";
import { getDb, nowIso } from ".";
import { changeLogStatements } from "./audit";
import { DEFAULT_PINNED } from "@/lib/metrics";

export interface PinnedMetric {
  metric_key: string;
  sort: number;
  target_value: number | null;
}

/** Tarjetas ancladas. Si nunca se configuraron, las del catálogo por defecto. */
export function pinnedStatement(db: D1Database) {
  return db.prepare("SELECT metric_key, sort, target_value, disabled_at FROM pinned_metrics ORDER BY sort, metric_key");
}

export function toPinned(rows: (PinnedMetric & { disabled_at: string | null })[]): PinnedMetric[] {
  if (rows.length === 0) return DEFAULT_PINNED.map((metric_key, sort) => ({ metric_key, sort, target_value: null }));
  return rows.filter((r) => !r.disabled_at).map(({ metric_key, sort, target_value }) => ({ metric_key, sort, target_value }));
}

export async function getPinnedMetrics(): Promise<PinnedMetric[]> {
  const db = await getDb();
  const { results } = await pinnedStatement(db).all<PinnedMetric & { disabled_at: string | null }>();
  return toPinned(results);
}

/** Guarda qué métricas se anclan, en qué orden y con qué meta. */
export async function savePinnedMetrics(items: { metric_key: string; pinned: boolean; sort: number; target_value: number | null }[], by: string) {
  const db = await getDb();
  const { results: before } = await db.prepare("SELECT metric_key, sort, target_value, disabled_at FROM pinned_metrics").all<PinnedMetric & { disabled_at: string | null }>();
  const now = nowIso();
  const statements: D1PreparedStatement[] = [];
  for (const item of items) {
    const prev = before.find((b) => b.metric_key === item.metric_key) ?? null;
    const after = { sort: item.sort, target_value: item.target_value, disabled_at: item.pinned ? null : (prev?.disabled_at ?? now) };
    statements.push(
      db
        .prepare(
          `INSERT INTO pinned_metrics (metric_key, sort, target_value, disabled_at, created_at, updated_at, created_by, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (metric_key) DO UPDATE SET sort = excluded.sort, target_value = excluded.target_value,
             disabled_at = excluded.disabled_at, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        )
        .bind(item.metric_key, after.sort, after.target_value, after.disabled_at, now, now, by, by),
      ...changeLogStatements(db, "pinned_metric", item.metric_key, prev, after, ["sort", "target_value", "disabled_at"], by),
    );
  }
  if (statements.length) await db.batch(statements);
}
