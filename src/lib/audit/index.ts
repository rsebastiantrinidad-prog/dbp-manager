/**
 * Historial de ediciones (spec técnico, sección 6). Compara el antes y el
 * después de una entidad y devuelve un cambio por campo modificado.
 */

export interface FieldChange {
  field: string;
  old_value: string | null;
  new_value: string | null;
}

const serialize = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "1" : "0";
  return typeof v === "number" ? String(v) : JSON.stringify(v);
};

/** Cambios entre `before` y `after` en los campos indicados. Sin `before`, es un alta. */
export function diffFields(before: object | null, after: object, fields: readonly string[]): FieldChange[] {
  const b = before as Record<string, unknown> | null;
  const a = after as Record<string, unknown>;
  const changes: FieldChange[] = [];
  for (const field of fields) {
    if (!(field in a)) continue;
    const oldValue = b ? serialize(b[field]) : null;
    const newValue = serialize(a[field]);
    if (oldValue !== newValue) changes.push({ field, old_value: oldValue, new_value: newValue });
  }
  return changes;
}
