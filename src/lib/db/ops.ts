import "server-only";
import { getDb, getEnv, nowIso } from ".";
import { changeLogStatements } from "./audit";
import { okrSettings, settingsStatement, toSettingsMap, type SettingsMap } from "./settings";
import { readPom } from "./pom";
import { ulid } from "@/lib/id";
import { addDays, weekStart, type IsoDate } from "@/lib/time";
import { syncLinear, type SyncResult } from "@/lib/linear/sync";
import type { FocusRow, Milestone, Project, Risk, Sector } from "@/lib/ops";
import type { Piece, PieceMetric } from "@/lib/marketing";
import type { OkrSettings } from "@/lib/okr/dash";

/** Operaciones y Marketing: lecturas en lote, riesgos, sectores y sincronización. */

export interface SyncState {
  last_sync_at: string | null;
  last_error: string | null;
  last_error_at: string | null;
  counts: string | null;
}

export interface WorkData {
  projects: Project[];
  milestones: Milestone[];
  risks: Risk[];
  pieces: Piece[];
  pieceMetrics: PieceMetric[];
  sectors: Sector[];
  sync: SyncState | null;
  settings: { deliverableWindow: number; unmeasuredDays: number; channelGoals: Record<string, number>; okr: OkrSettings };
  hasLinearKey: boolean;
}

const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

function workSettings(map: SettingsMap) {
  const goals = map.channel_goals;
  return {
    deliverableWindow: num(map.deliverable_window_days, 14),
    unmeasuredDays: num(map.unmeasured_days, 7),
    channelGoals: goals && typeof goals === "object" ? (goals as Record<string, number>) : {},
    okr: okrSettings(map),
  };
}

/** Todo lo que leen Operaciones, Marketing y el Dash, en un lote. */
export async function getWorkData(): Promise<WorkData> {
  const db = await getDb();
  const env = (await getEnv()) as unknown as { LINEAR_API_KEY?: string };
  const [projects, milestones, risks, pieces, metrics, sectors, sync, settings] = await db.batch([
    db.prepare("SELECT id, name, url, vertical, kind, status_type, status_name, target_date, progress FROM projects_cache WHERE removed_at IS NULL"),
    db.prepare("SELECT id, project_id, name, target_date, progress, sort FROM milestones_cache WHERE removed_at IS NULL"),
    db.prepare("SELECT id, title, description, project_id, probability, impact, status, owner, mitigation, review_date FROM risks WHERE disabled_at IS NULL ORDER BY status, probability * impact DESC"),
    db.prepare("SELECT id, identifier, title, url, channel, format, pillar, state_type, planned_date, published_at FROM content_pieces_cache WHERE removed_at IS NULL"),
    db.prepare("SELECT piece_id, measured_on, impressions, reactions, comments, shares FROM piece_metrics WHERE measured_on >= ?").bind(addDays(new Date().toISOString().slice(0, 10), -400)),
    db.prepare("SELECT foco_id, name, vertical, weekly_goal FROM pom_sectors ORDER BY name"),
    db.prepare("SELECT last_sync_at, last_error, last_error_at, counts FROM linear_sync_state WHERE key = 'linear'"),
    settingsStatement(db),
  ]);
  return {
    projects: projects.results as unknown as Project[],
    milestones: milestones.results as unknown as Milestone[],
    risks: risks.results as unknown as Risk[],
    pieces: pieces.results as unknown as Piece[],
    pieceMetrics: metrics.results as unknown as PieceMetric[],
    sectors: sectors.results as unknown as Sector[],
    sync: (sync.results[0] as unknown as SyncState) ?? null,
    settings: workSettings(toSettingsMap(settings.results as { key: string; value: string }[])),
    hasLinearKey: Boolean(env.LINEAR_API_KEY),
  };
}

/** Bloques de foco de las últimas `weeks` semanas, con la actual (por defecto 2). */
export async function getFocus(email: string, today: IsoDate, weeks = 2): Promise<{ available: boolean; focos: { id: string; name: string }[]; rows: FocusRow[] }> {
  return readPom(email, addDays(weekStart(today), -7 * (weeks - 1)), today);
}

export async function runLinearSync(): Promise<SyncResult> {
  const env = (await getEnv()) as unknown as { LINEAR_API_KEY?: string };
  return syncLinear(await getDb(), env.LINEAR_API_KEY);
}

// --- Riesgos -------------------------------------------------------------------

export interface RiskInput {
  title: string;
  description: string | null;
  project_id: string | null;
  probability: number;
  impact: number;
  owner: string | null;
  mitigation: string | null;
  review_date: IsoDate | null;
}

const RISK_FIELDS = ["title", "description", "project_id", "probability", "impact", "owner", "mitigation", "review_date"] as const;

export async function saveRisk(id: string | null, input: RiskInput, by: string): Promise<boolean> {
  const db = await getDb();
  const now = nowIso();
  if (!id) {
    const newId = ulid();
    await db.batch([
      db
        .prepare(
          `INSERT INTO risks (id, title, description, project_id, probability, impact, owner, mitigation, review_date, created_at, updated_at, created_by, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(newId, input.title, input.description, input.project_id, input.probability, input.impact, input.owner, input.mitigation, input.review_date, now, now, by, by),
      ...changeLogStatements(db, "risk", newId, null, input, RISK_FIELDS, by),
    ]);
    return true;
  }
  const before = await db.prepare(`SELECT ${RISK_FIELDS.join(", ")} FROM risks WHERE id = ?`).bind(id).first<RiskInput>();
  if (!before) return false;
  await db.batch([
    db
      .prepare(`UPDATE risks SET ${RISK_FIELDS.map((f) => `${f} = ?`).join(", ")}, updated_at = ?, updated_by = ? WHERE id = ?`)
      .bind(input.title, input.description, input.project_id, input.probability, input.impact, input.owner, input.mitigation, input.review_date, now, by, id),
    ...changeLogStatements(db, "risk", id, before, input, RISK_FIELDS, by),
  ]);
  return true;
}

/** Cambia el estado: mitigado, cerrado (con motivo) o vuelve a abierto. */
export async function setRiskStatus(id: string, status: "open" | "mitigated" | "closed", reason: string | null, by: string): Promise<boolean> {
  const db = await getDb();
  const before = await db.prepare("SELECT status, closed_reason FROM risks WHERE id = ?").bind(id).first<{ status: string; closed_reason: string | null }>();
  if (!before) return false;
  const after = { status, closed_reason: status === "closed" ? reason : null };
  await db.batch([
    db.prepare("UPDATE risks SET status = ?, closed_reason = ?, updated_at = ?, updated_by = ? WHERE id = ?").bind(after.status, after.closed_reason, nowIso(), by, id),
    ...changeLogStatements(db, "risk", id, before, after, ["status", "closed_reason"], by, reason),
  ]);
  return true;
}

// --- Sectores de PoM y métricas de piezas -----------------------------------------

export async function saveSector(fococId: string, name: string, vertical: string | null, weeklyGoal: number | null, by: string) {
  const db = await getDb();
  const now = nowIso();
  await db
    .prepare(
      `INSERT INTO pom_sectors (foco_id, name, vertical, weekly_goal, created_at, updated_at, created_by, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (foco_id) DO UPDATE SET name = excluded.name, vertical = excluded.vertical, weekly_goal = excluded.weekly_goal, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    )
    .bind(fococId, name.slice(0, 80), vertical, weeklyGoal, now, now, by, by)
    .run();
}

export async function addPieceMetric(pieceId: string, m: Omit<PieceMetric, "piece_id">, by: string): Promise<boolean> {
  const db = await getDb();
  const exists = await db.prepare("SELECT 1 FROM content_pieces_cache WHERE id = ?").bind(pieceId).first();
  if (!exists) return false;
  await db
    .prepare("INSERT INTO piece_metrics (id, piece_id, measured_on, impressions, reactions, comments, shares, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(ulid(), pieceId, m.measured_on, m.impressions, m.reactions, m.comments, m.shares, by)
    .run();
  return true;
}
