import "server-only";
import { getDb, nowIso } from ".";
import { changeLogStatements } from "./audit";
import { commercialSettings, okrSettings, settingsStatement, toSettingsMap, type CommercialSettings } from "./settings";
import { ulid } from "@/lib/id";
import type { CatalogOption, InteractionRow, LeadSummary, Stage, StageHistoryRow } from "@/lib/commercial";
import { interactionInstant, LEAD_FIELDS, type InteractionInput, type LeadCatalogs, type LeadInput, type PauseChange, type StageChange } from "@/lib/commercial/forms";
import type { OkrSettings } from "@/lib/okr/dash";
import { metricsReadFrom } from "@/lib/metrics";
import { addDays, type IsoDate } from "@/lib/time";

/**
 * Leads, interacciones e historial de etapas (spec técnico 7.3). Lecturas
 * agrupadas en un lote por pantalla; escrituras con su historial en el mismo lote.
 */

const SUMMARY_COLUMNS =
  "id, company, contact_name, stage_key, status, origin_key, industry_key, value_amount, value_currency, probability, next_action_date, next_action_text, paused_until, last_interaction_at, created_at, priority";

export interface LeadDetail extends LeadSummary {
  role: string | null;
  phone: string | null;
  email: string | null;
  origin_detail: string | null;
  pain: string | null;
  notes: string | null;
  lost_reason: string | null;
  tags: string;
  address: string | null;
  maps_url: string | null;
  scrappy_score: number | null;
  scrappy_rating: number | null;
  scrappy_reviews: number | null;
  anonymized_at: string | null;
  updated_at: string;
}

export interface InteractionDetail extends InteractionRow {
  id: string;
  summary: string | null;
}

const catalogStatement = (db: D1Database) =>
  db.prepare("SELECT kind, key, label, sort, probability, is_terminal FROM catalog_items WHERE disabled_at IS NULL AND kind IN ('lead_stage', 'lead_origin', 'industry') ORDER BY sort, label");

type CatalogRow = { kind: string; key: string; label: string; sort: number; probability: number | null; is_terminal: number };

function toCatalogs(rows: CatalogRow[]): LeadCatalogs {
  const pick = (kind: string): CatalogOption[] => rows.filter((r) => r.kind === kind).map(({ key, label }) => ({ key, label }));
  return {
    stages: rows.filter((r) => r.kind === "lead_stage").map(({ key, label, sort, probability, is_terminal }): Stage => ({ key, label, sort, probability, is_terminal })),
    origins: pick("lead_origin"),
    industries: pick("industry"),
  };
}

export async function getLeadCatalogs(): Promise<LeadCatalogs> {
  const db = await getDb();
  const { results } = await catalogStatement(db).all<CatalogRow>();
  return toCatalogs(results);
}

export interface CommercialData {
  leads: LeadSummary[];
  interactions: InteractionRow[];
  history: StageHistoryRow[];
  catalogs: LeadCatalogs;
  settings: CommercialSettings;
  okr: OkrSettings;
}

/**
 * Todo lo que necesitan Resumen, Planificación y el Dash, en un lote. Los
 * leads se leen con columnas mínimas; interacciones e historial, solo desde
 * la semana anterior o el inicio del Q.
 */
export async function getCommercialData(today: IsoDate): Promise<CommercialData> {
  const db = await getDb();
  // Desde la semana anterior o el inicio del Q, y al menos 120 días (tasa de cierre a 90 días).
  const metricsFrom = metricsReadFrom(today);
  const longFrom = addDays(today, -120);
  const from = new Date(`${metricsFrom < longFrom ? metricsFrom : longFrom}T00:00:00-03:00`).toISOString();
  const [leads, interactions, history, catalogs, settings] = await db.batch([
    db.prepare(`SELECT ${SUMMARY_COLUMNS} FROM leads WHERE disabled_at IS NULL`),
    db.prepare("SELECT lead_id, at, type FROM interactions WHERE disabled_at IS NULL AND at >= ?").bind(from),
    db.prepare("SELECT lead_id, from_stage, to_stage, at FROM lead_stage_history WHERE at >= ?").bind(from),
    catalogStatement(db),
    settingsStatement(db),
  ]);
  const map = toSettingsMap(settings.results as { key: string; value: string }[]);
  return {
    leads: leads.results as unknown as LeadSummary[],
    interactions: interactions.results as unknown as InteractionRow[],
    history: history.results as unknown as StageHistoryRow[],
    catalogs: toCatalogs(catalogs.results as unknown as CatalogRow[]),
    settings: commercialSettings(map),
    okr: okrSettings(map),
  };
}

export async function getLeadDetail(id: string) {
  const db = await getDb();
  const [lead, interactions, history] = await db.batch([
    db.prepare("SELECT * FROM leads WHERE id = ? AND disabled_at IS NULL").bind(id),
    db.prepare("SELECT id, lead_id, at, type, summary FROM interactions WHERE lead_id = ? AND disabled_at IS NULL ORDER BY at DESC LIMIT 50").bind(id),
    db.prepare("SELECT lead_id, from_stage, to_stage, at FROM lead_stage_history WHERE lead_id = ? ORDER BY at DESC LIMIT 50").bind(id),
  ]);
  const row = lead.results[0] as LeadDetail | undefined;
  if (!row) return null;
  return {
    lead: row,
    interactions: interactions.results as unknown as InteractionDetail[],
    history: history.results as unknown as StageHistoryRow[],
  };
}

async function findLead(db: D1Database, id: string) {
  return db.prepare("SELECT * FROM leads WHERE id = ? AND disabled_at IS NULL").bind(id).first<LeadDetail>();
}

const leadValues = (input: LeadInput) => [
  input.company,
  input.contact_name,
  input.role,
  input.phone,
  input.email,
  input.industry_key,
  input.origin_key,
  input.origin_detail,
  input.pain,
  input.notes,
  input.value_amount,
  input.value_currency,
  input.probability,
  input.next_action_date,
  input.next_action_text,
  input.priority,
  JSON.stringify(input.tags),
  input.address,
  input.maps_url,
];

const forLog = (input: LeadInput) => ({ ...input, tags: JSON.stringify(input.tags) });

export async function createLead(input: LeadInput, stageKey: string, by: string): Promise<string> {
  const db = await getDb();
  const id = ulid();
  const now = nowIso();
  await db.batch([
    db
      .prepare(
        `INSERT INTO leads (${LEAD_FIELDS.join(", ")}, id, stage_key, status, created_at, updated_at, created_by, updated_by)
         VALUES (${LEAD_FIELDS.map(() => "?").join(", ")}, ?, ?, 'active', ?, ?, ?, ?)`,
      )
      .bind(...leadValues(input), id, stageKey, now, now, by, by),
    db.prepare("INSERT INTO lead_stage_history (id, lead_id, from_stage, to_stage, at, by) VALUES (?, ?, NULL, ?, ?, ?)").bind(ulid(), id, stageKey, now, by),
    ...changeLogStatements(db, "lead", id, null, { ...forLog(input), stage_key: stageKey }, [...LEAD_FIELDS, "stage_key"], by),
  ]);
  return id;
}

export async function updateLead(id: string, input: LeadInput, by: string): Promise<boolean> {
  const db = await getDb();
  const before = await findLead(db, id);
  if (!before || before.anonymized_at) return false;
  await db.batch([
    db
      .prepare(`UPDATE leads SET ${LEAD_FIELDS.map((f) => `${f} = ?`).join(", ")}, updated_at = ?, updated_by = ? WHERE id = ?`)
      .bind(...leadValues(input), nowIso(), by, id),
    ...changeLogStatements(db, "lead", id, before, forLog(input), LEAD_FIELDS, by),
  ]);
  return true;
}

/** Registra una interacción y, si viene, la próxima acción. */
export async function addInteraction(leadId: string, input: InteractionInput, by: string): Promise<boolean> {
  const db = await getDb();
  const before = await findLead(db, leadId);
  if (!before || before.anonymized_at) return false;
  const now = nowIso();
  const statements = [
    db
      .prepare("INSERT INTO interactions (id, lead_id, at, type, summary, created_at, updated_at, created_by, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(ulid(), leadId, interactionInstant(input.date), input.type, input.summary, now, now, by, by),
  ];
  if (input.next_action_date || input.next_action_text) {
    const after = { next_action_date: input.next_action_date, next_action_text: input.next_action_text };
    statements.push(
      db.prepare("UPDATE leads SET next_action_date = ?, next_action_text = ?, updated_at = ?, updated_by = ? WHERE id = ?").bind(after.next_action_date, after.next_action_text, now, by, leadId),
      ...changeLogStatements(db, "lead", leadId, before, after, ["next_action_date", "next_action_text"], by),
    );
  }
  await db.batch(statements);
  return true;
}

export async function changeStage(leadId: string, change: StageChange, by: string): Promise<boolean> {
  const db = await getDb();
  const before = await findLead(db, leadId);
  if (!before || before.anonymized_at) return false;
  if (before.stage_key === change.stage_key && before.status === change.status) return true;
  const now = nowIso();
  const after = { ...change, paused_until: null };
  await db.batch([
    db
      .prepare("UPDATE leads SET stage_key = ?, status = ?, lost_reason = ?, paused_until = NULL, updated_at = ?, updated_by = ? WHERE id = ?")
      .bind(change.stage_key, change.status, change.lost_reason, now, by, leadId),
    ...(before.stage_key !== change.stage_key
      ? [db.prepare("INSERT INTO lead_stage_history (id, lead_id, from_stage, to_stage, at, by) VALUES (?, ?, ?, ?, ?, ?)").bind(ulid(), leadId, before.stage_key, change.stage_key, now, by)]
      : []),
    ...changeLogStatements(db, "lead", leadId, before, after, ["stage_key", "status", "lost_reason", "paused_until"], by),
  ]);
  return true;
}

export async function setPause(leadId: string, change: PauseChange, by: string): Promise<boolean> {
  const db = await getDb();
  const before = await findLead(db, leadId);
  if (!before || before.anonymized_at) return false;
  // Solo se pausa un lead activo y solo se retoma uno pausado.
  if ((change.status === "paused" && before.status !== "active") || (change.status === "active" && before.status !== "paused")) return false;
  await db.batch([
    db.prepare("UPDATE leads SET status = ?, paused_until = ?, updated_at = ?, updated_by = ? WHERE id = ?").bind(change.status, change.paused_until, nowIso(), by, leadId),
    ...changeLogStatements(db, "lead", leadId, before, change, ["status", "paused_until"], by),
  ]);
  return true;
}

/** Campos personales que se vacían al anonimizar. Fechas, etapas y tipos se conservan. */
export const PERSONAL_FIELDS = [
  "company", "contact_name", "role", "phone", "email", "origin_detail", "pain", "notes", "lost_reason",
  "tags", "address", "maps_url", "next_action_text", "external_id",
] as const;

/**
 * Anonimiza un lead (pedido de supresión): vacía sus datos personales, los
 * resúmenes de sus interacciones y los valores del historial de cambios.
 */
export async function anonymizeLead(leadId: string, by: string): Promise<boolean> {
  const db = await getDb();
  const before = await findLead(db, leadId);
  if (!before || before.anonymized_at) return false;
  const now = nowIso();
  const sets = PERSONAL_FIELDS.map((f) => (f === "tags" ? "tags = '[]'" : `${f} = NULL`)).join(", ");
  await db.batch([
    db.prepare(`UPDATE leads SET ${sets}, anonymized_at = ?, updated_at = ?, updated_by = ? WHERE id = ?`).bind(now, now, by, leadId),
    db.prepare("UPDATE interactions SET summary = NULL, updated_at = ?, updated_by = ? WHERE lead_id = ?").bind(now, by, leadId),
    db.prepare("UPDATE change_log SET old_value = NULL, new_value = NULL, reason = 'Anonimizado' WHERE entity = 'lead' AND entity_id = ?").bind(leadId),
    db
      .prepare("INSERT INTO change_log (id, entity, entity_id, field, old_value, new_value, reason, changed_at, changed_by) VALUES (?, 'lead', ?, 'anonymized_at', NULL, ?, 'Pedido de supresión', ?, ?)")
      .bind(ulid(), leadId, now, now, by),
  ]);
  return true;
}
