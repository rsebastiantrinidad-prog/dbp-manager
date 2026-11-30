import "server-only";
import { diffFields } from "@/lib/audit";
import { ulid } from "@/lib/id";

/** Sentencias de `change_log` para un cambio, para sumar al mismo lote que la escritura. */
export function changeLogStatements(
  db: D1Database,
  entity: string,
  entityId: string,
  before: object | null,
  after: object,
  fields: readonly string[],
  by: string,
  reason: string | null = null,
): D1PreparedStatement[] {
  const at = new Date().toISOString();
  return diffFields(before, after, fields).map((c) =>
    db
      .prepare(
        "INSERT INTO change_log (id, entity, entity_id, field, old_value, new_value, reason, changed_at, changed_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(ulid(), entity, entityId, c.field, c.old_value, c.new_value, reason, at, by),
  );
}
