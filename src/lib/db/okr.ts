import "server-only";
import { getDb, nowIso } from ".";
import { changeLogStatements } from "./audit";
import { okrSettings, settingsStatement, toSettingsMap } from "./settings";
import { ulid } from "@/lib/id";
import type { KeyResultRow, ObjectiveRow, OkrSettings } from "@/lib/okr/dash";
import type { KeyResultInput, KrUpdateInput, ObjectiveInput } from "@/lib/okr/forms";
import type { IsoDate, Quarter } from "@/lib/time";

/**
 * Objetivos, Key Results y notas de la semana (spec técnico 7.2). Las lecturas
 * de cada pantalla van en un solo lote; cada escritura suma su `change_log` en
 * el mismo lote.
 */

const OBJECTIVE_COLUMNS = "id, quarter, title, vertical, description, sort, disabled_at";
const KR_COLUMNS =
  "k.id, k.objective_id, k.title, k.type, k.unit, k.start_value, k.target_value, k.current_value, k.is_done, k.target_date, k.thresholds, k.last_updated_at, k.sort, k.disabled_at, k.metric_key";
const OBJECTIVE_FIELDS = ["quarter", "title", "vertical", "description", "sort"] as const;
const KR_FIELDS = ["title", "type", "metric_key", "unit", "start_value", "target_value", "target_date", "sort"] as const;

type WithDisabled<T> = T & { disabled_at: string | null };

export interface DashData {
  objectives: ObjectiveRow[];
  keyResults: KeyResultRow[];
  note: { body: string; updated_at: string } | null;
  settings: OkrSettings;
}

/** Todo lo que lee el Dash, en un solo lote. */
export async function getDashData(quarter: Quarter, weekStart: IsoDate): Promise<DashData> {
  const db = await getDb();
  const [objectives, keyResults, note, settings] = await db.batch([
    db.prepare(`SELECT ${OBJECTIVE_COLUMNS} FROM objectives WHERE quarter = ? AND disabled_at IS NULL`).bind(quarter),
    db
      .prepare(
        `SELECT ${KR_COLUMNS} FROM key_results k JOIN objectives o ON o.id = k.objective_id
         WHERE o.quarter = ? AND o.disabled_at IS NULL AND k.disabled_at IS NULL`,
      )
      .bind(quarter),
    db.prepare("SELECT body, updated_at FROM weekly_notes WHERE week_start = ?").bind(weekStart),
    settingsStatement(db),
  ]);
  return {
    objectives: objectives.results as unknown as ObjectiveRow[],
    keyResults: keyResults.results as unknown as KeyResultRow[],
    note: (note.results[0] as DashData["note"]) ?? null,
    settings: okrSettings(toSettingsMap(settings.results as { key: string; value: string }[])),
  };
}

/** Objetivos y KR del Q para Config, incluidos los dados de baja (para restaurarlos). */
export async function getQuarterForConfig(quarter: Quarter) {
  const db = await getDb();
  const [objectives, keyResults] = await db.batch([
    db.prepare(`SELECT ${OBJECTIVE_COLUMNS} FROM objectives WHERE quarter = ? ORDER BY disabled_at IS NOT NULL, sort, title`).bind(quarter),
    db
      .prepare(
        `SELECT ${KR_COLUMNS} FROM key_results k JOIN objectives o ON o.id = k.objective_id
         WHERE o.quarter = ? ORDER BY k.disabled_at IS NOT NULL, k.sort, k.title`,
      )
      .bind(quarter),
  ]);
  return {
    objectives: objectives.results as unknown as WithDisabled<ObjectiveRow>[],
    keyResults: keyResults.results as unknown as WithDisabled<KeyResultRow>[],
  };
}

async function findObjective(db: D1Database, id: string) {
  return db.prepare(`SELECT ${OBJECTIVE_COLUMNS} FROM objectives WHERE id = ?`).bind(id).first<WithDisabled<ObjectiveRow>>();
}

async function findKr(db: D1Database, id: string) {
  return db.prepare(`SELECT ${KR_COLUMNS} FROM key_results k WHERE k.id = ?`).bind(id).first<WithDisabled<KeyResultRow>>();
}

export async function createObjective(input: ObjectiveInput, by: string): Promise<string> {
  const db = await getDb();
  const id = ulid();
  const now = nowIso();
  await db.batch([
    db
      .prepare(
        `INSERT INTO objectives (id, quarter, title, vertical, description, sort, created_at, updated_at, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, input.quarter, input.title, input.vertical, input.description, input.sort, now, now, by, by),
    ...changeLogStatements(db, "objective", id, null, input, OBJECTIVE_FIELDS, by),
  ]);
  return id;
}

export async function updateObjective(id: string, input: ObjectiveInput, by: string): Promise<boolean> {
  const db = await getDb();
  const before = await findObjective(db, id);
  if (!before) return false;
  await db.batch([
    db
      .prepare("UPDATE objectives SET quarter = ?, title = ?, vertical = ?, description = ?, sort = ?, updated_at = ?, updated_by = ? WHERE id = ?")
      .bind(input.quarter, input.title, input.vertical, input.description, input.sort, nowIso(), by, id),
    ...changeLogStatements(db, "objective", id, before, input, OBJECTIVE_FIELDS, by),
  ]);
  return true;
}

export async function setObjectiveDisabled(id: string, disabled: boolean, by: string): Promise<boolean> {
  const db = await getDb();
  const before = await findObjective(db, id);
  if (!before) return false;
  const now = nowIso();
  const after = { disabled_at: disabled ? now : null };
  await db.batch([
    db.prepare("UPDATE objectives SET disabled_at = ?, updated_at = ?, updated_by = ? WHERE id = ?").bind(after.disabled_at, now, by, id),
    ...changeLogStatements(db, "objective", id, before, after, ["disabled_at"], by),
  ]);
  return true;
}

export async function createKeyResult(objectiveId: string, input: KeyResultInput, by: string): Promise<string | null> {
  const db = await getDb();
  if (!(await findObjective(db, objectiveId))) return null;
  const id = ulid();
  const now = nowIso();
  await db.batch([
    db
      .prepare(
        `INSERT INTO key_results (id, objective_id, title, type, metric_key, unit, start_value, target_value, current_value, target_date, sort, created_at, updated_at, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, objectiveId, input.title, input.type, input.metric_key, input.unit, input.start_value, input.target_value, input.start_value, input.target_date, input.sort, now, now, by, by),
    ...changeLogStatements(db, "key_result", id, null, input, KR_FIELDS, by),
  ]);
  return id;
}

export async function updateKeyResult(id: string, input: KeyResultInput, by: string): Promise<boolean> {
  const db = await getDb();
  const before = await findKr(db, id);
  if (!before) return false;
  await db.batch([
    db
      .prepare(
        "UPDATE key_results SET title = ?, type = ?, metric_key = ?, unit = ?, start_value = ?, target_value = ?, target_date = ?, sort = ?, updated_at = ?, updated_by = ? WHERE id = ?",
      )
      .bind(input.title, input.type, input.metric_key, input.unit, input.start_value, input.target_value, input.target_date, input.sort, nowIso(), by, id),
    ...changeLogStatements(db, "key_result", id, before, input, KR_FIELDS, by),
  ]);
  return true;
}

export async function setKeyResultDisabled(id: string, disabled: boolean, by: string): Promise<boolean> {
  const db = await getDb();
  const before = await findKr(db, id);
  if (!before) return false;
  const now = nowIso();
  const after = { disabled_at: disabled ? now : null };
  await db.batch([
    db.prepare("UPDATE key_results SET disabled_at = ?, updated_at = ?, updated_by = ? WHERE id = ?").bind(after.disabled_at, now, by, id),
    ...changeLogStatements(db, "key_result", id, before, after, ["disabled_at"], by),
  ]);
  return true;
}

export async function getKeyResultType(id: string) {
  const db = await getDb();
  return db.prepare("SELECT type FROM key_results WHERE id = ? AND disabled_at IS NULL").bind(id).first<{ type: KeyResultRow["type"] }>();
}

/** "Actualizar" un KR manual: nuevo valor, fila en `kr_updates` y en `change_log`. */
export async function recordKrUpdate(id: string, input: KrUpdateInput, by: string): Promise<boolean> {
  const db = await getDb();
  const before = await findKr(db, id);
  if (!before || before.disabled_at || before.type === "auto") return false;
  const now = nowIso();
  const after =
    input.is_done == null ? { current_value: input.value } : { is_done: input.is_done ? 1 : 0 };
  await db.batch([
    input.is_done == null
      ? db.prepare("UPDATE key_results SET current_value = ?, last_updated_at = ?, updated_at = ?, updated_by = ? WHERE id = ?").bind(input.value, now, now, by, id)
      : db.prepare("UPDATE key_results SET is_done = ?, last_updated_at = ?, updated_at = ?, updated_by = ? WHERE id = ?").bind(input.is_done ? 1 : 0, now, now, by, id),
    db
      .prepare("INSERT INTO kr_updates (id, key_result_id, value, is_done, note, at, by) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(ulid(), id, input.value, input.is_done == null ? null : input.is_done ? 1 : 0, input.note, now, by),
    ...changeLogStatements(db, "key_result", id, before, after, ["current_value", "is_done"], by, input.note),
  ]);
  return true;
}

export async function saveWeeklyNote(weekStart: IsoDate, body: string, by: string): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db
    .prepare(
      `INSERT INTO weekly_notes (week_start, body, created_at, updated_at, created_by, updated_by) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (week_start) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    )
    .bind(weekStart, body, now, now, by, by)
    .run();
}
