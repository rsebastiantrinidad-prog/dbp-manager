import "server-only";
import { getDb, nowIso } from ".";
import { changeLogStatements } from "./audit";
import { ulid } from "@/lib/id";
import type { CatalogOption } from "@/lib/commercial";
import type { ExistingLead, ImportPlan } from "@/lib/import/scrappy";

/**
 * Escritura de una importación de Scrappy (spec técnico 11). Cada llamada
 * escribe una tanda que entra en el tope de 50 consultas por invocación; la
 * pantalla vuelve a llamar hasta que no quede nada. Como el plan se recalcula
 * contra la base, repetir una tanda no duplica.
 */

/** Escrituras por tanda: deja lugar a las lecturas de sesión y del plan. */
export const WRITE_BUDGET = 36;

export async function getImportContext(): Promise<{ existing: ExistingLead[]; industries: CatalogOption[] }> {
  const db = await getDb();
  const [leads, industries] = await db.batch([
    db.prepare(
      "SELECT id, external_id, company, phone, email, address, maps_url, scrappy_score, scrappy_rating, scrappy_reviews FROM leads WHERE disabled_at IS NULL",
    ),
    db.prepare("SELECT key, label FROM catalog_items WHERE kind = 'industry'"),
  ]);
  return { existing: leads.results as unknown as ExistingLead[], industries: industries.results as unknown as CatalogOption[] };
}

export interface ChunkResult {
  created: number;
  updated: number;
  /** Quedan altas o cambios por aplicar. */
  remaining: number;
}

export async function applyImportChunk(plan: ImportPlan, by: string): Promise<ChunkResult> {
  const db = await getDb();
  const now = nowIso();
  const statements: D1PreparedStatement[] = [];

  // Rubros nuevos: primero, para que las altas los encuentren.
  for (const ind of plan.newIndustries) {
    if (statements.length >= WRITE_BUDGET) break;
    statements.push(
      db
        .prepare("INSERT OR IGNORE INTO catalog_items (id, kind, key, label, sort, created_at, updated_at, created_by, updated_by) VALUES (?, 'industry', ?, ?, 50, ?, ?, ?, ?)")
        .bind(`industry_${ind.key}`, ind.key, ind.label.slice(0, 80), now, now, by, by),
    );
  }

  let created = 0;
  for (const lead of plan.create) {
    if (statements.length + 2 > WRITE_BUDGET) break;
    const id = ulid();
    statements.push(
      db
        .prepare(
          `INSERT INTO leads (id, company, phone, email, notes, industry_key, origin_key, origin_detail, stage_key, status, paused_until, lost_reason,
             priority, tags, next_action_date, next_action_text, address, maps_url, scrappy_score, scrappy_rating, scrappy_reviews, external_id,
             created_at, updated_at, created_by, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, 'scrappy', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          lead.company,
          lead.phone,
          lead.email,
          lead.notes,
          lead.industry_key,
          lead.origin_detail,
          lead.stage_key,
          lead.status,
          lead.paused_until,
          lead.lost_reason,
          lead.priority,
          JSON.stringify(lead.tags),
          lead.next_action_date,
          lead.next_action_text,
          lead.address,
          lead.maps_url,
          lead.scrappy_score,
          lead.scrappy_rating,
          lead.scrappy_reviews,
          lead.external_id,
          now,
          now,
          by,
          by,
        ),
      db.prepare("INSERT INTO lead_stage_history (id, lead_id, from_stage, to_stage, at, by) VALUES (?, ?, NULL, ?, ?, ?)").bind(ulid(), id, lead.stage_key, now, by),
    );
    created++;
  }

  let updated = 0;
  for (const u of plan.update) {
    const cost = 1 + u.changes.length;
    if (statements.length + cost > WRITE_BUDGET) break;
    const sets = u.changes.map((c) => `${c.field} = ?`).join(", ");
    statements.push(
      db.prepare(`UPDATE leads SET ${sets}, updated_at = ?, updated_by = ? WHERE id = ?`).bind(...u.changes.map((c) => c.to), now, by, u.id),
      ...changeLogStatements(
        db,
        "lead",
        u.id,
        Object.fromEntries(u.changes.map((c) => [c.field, c.from])),
        Object.fromEntries(u.changes.map((c) => [c.field, c.to])),
        u.changes.map((c) => c.field),
        by,
        "Importación de Scrappy",
      ),
    );
    updated++;
  }

  if (statements.length) await db.batch(statements);
  return { created, updated, remaining: plan.create.length - created + plan.update.length - updated };
}

export async function recordImportBatch(filename: string | null, counts: { created: number; updated: number; skipped: number }, by: string) {
  const db = await getDb();
  await db
    .prepare("INSERT INTO import_batches (id, source, filename, at, by, created, updated, skipped) VALUES (?, 'scrappy', ?, ?, ?, ?, ?, ?)")
    .bind(ulid(), filename?.slice(0, 200) ?? null, nowIso(), by, counts.created, counts.updated, counts.skipped)
    .run();
}

export async function listImportBatches() {
  const db = await getDb();
  const { results } = await db
    .prepare("SELECT id, source, filename, at, created, updated, skipped FROM import_batches ORDER BY at DESC LIMIT 10")
    .all<{ id: string; source: string; filename: string | null; at: string; created: number; updated: number; skipped: number }>();
  return results;
}
