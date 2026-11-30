/**
 * Traducción de Linear a las tablas *_cache (spec MVP-3) y plan de escritura:
 * solo se escribe lo que cambió (hash por fila). Puro y sin red.
 */

export const VERTICAL_LABELS: Record<string, string> = {
  comercial: "comercial",
  marketing: "marketing",
  operaciones: "operaciones",
  finanzas: "finanzas",
  transversal: "transversal",
};
export const KIND_LABELS: Record<string, "client" | "internal"> = { cliente: "client", interno: "internal" };

export const CHANNELS = ["LinkedIn", "Instagram", "Web", "Newsletter"];
export const FORMATS = ["Post", "Carrusel", "Video", "Artículo", "Newsletter"];

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

// --- Lo que devuelve la API (solo los campos que se piden) ------------------

export interface LinearLabel {
  name: string;
  parent?: { name: string } | null;
}

export interface LinearMilestone {
  id: string;
  name: string;
  targetDate: string | null;
  progress: number | null;
  sortOrder: number | null;
}

export interface LinearProject {
  id: string;
  name: string;
  url: string | null;
  targetDate: string | null;
  progress: number | null;
  status: { name: string; type: string } | null;
  labels: { nodes: LinearLabel[] };
  projectMilestones: { nodes: LinearMilestone[] };
}

export interface LinearIssue {
  id: string;
  identifier: string | null;
  title: string;
  url: string | null;
  dueDate: string | null;
  completedAt: string | null;
  state: { type: string } | null;
  labels: { nodes: LinearLabel[] };
}

// --- Filas de las tablas --------------------------------------------------

export interface ProjectRow {
  id: string;
  name: string;
  url: string | null;
  vertical: string | null;
  kind: "client" | "internal" | null;
  status_type: string;
  status_name: string | null;
  target_date: string | null;
  progress: number;
}

export interface MilestoneRow {
  id: string;
  project_id: string;
  name: string;
  target_date: string | null;
  progress: number;
  sort: number;
}

export interface PieceRow {
  id: string;
  identifier: string | null;
  title: string;
  url: string | null;
  channel: string | null;
  format: string | null;
  pillar: string | null;
  state_type: string;
  planned_date: string | null;
  published_at: string | null;
}

const clamp01 = (n: number | null | undefined) => Math.max(0, Math.min(1, Number(n ?? 0)));
const date = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

export function mapProject(p: LinearProject): { project: ProjectRow; milestones: MilestoneRow[] } {
  let vertical: string | null = null;
  let kind: "client" | "internal" | null = null;
  for (const l of p.labels?.nodes ?? []) {
    const n = norm(l.name);
    if (!vertical && VERTICAL_LABELS[n]) vertical = VERTICAL_LABELS[n];
    if (!kind && KIND_LABELS[n]) kind = KIND_LABELS[n];
  }
  return {
    project: {
      id: p.id,
      name: p.name,
      url: p.url ?? null,
      vertical,
      kind,
      status_type: p.status?.type ?? "backlog",
      status_name: p.status?.name ?? null,
      target_date: date(p.targetDate),
      progress: clamp01(p.progress),
    },
    milestones: (p.projectMilestones?.nodes ?? []).map((m, i) => ({
      id: m.id,
      project_id: p.id,
      name: m.name,
      target_date: date(m.targetDate),
      progress: clamp01(m.progress),
      sort: m.sortOrder ?? i,
    })),
  };
}

/** Canal, formato y pilar salen de las etiquetas de la tarea (por grupo o por nombre). */
export function mapPiece(i: LinearIssue): PieceRow {
  let channel: string | null = null;
  let format: string | null = null;
  let pillar: string | null = null;
  const rest: string[] = [];
  for (const l of i.labels?.nodes ?? []) {
    const group = l.parent ? norm(l.parent.name) : "";
    const ch = CHANNELS.find((c) => norm(c) === norm(l.name));
    const fo = FORMATS.find((f) => norm(f) === norm(l.name));
    if (group === "canal" || (!group && ch && !channel)) channel ??= ch ?? l.name;
    else if (group === "formato" || (!group && fo && !format)) format ??= fo ?? l.name;
    else if (group === "pilar") pillar ??= l.name;
    else rest.push(l.name);
  }
  // "Newsletter" puede ser canal y formato a la vez.
  if (channel === "Newsletter" && !format) format = "Newsletter";
  return {
    id: i.id,
    identifier: i.identifier ?? null,
    title: i.title,
    url: i.url ?? null,
    channel,
    format,
    pillar: pillar ?? rest[0] ?? null,
    state_type: i.state?.type ?? "backlog",
    planned_date: date(i.dueDate),
    published_at: i.state?.type === "completed" ? (i.completedAt ?? null) : null,
  };
}

/** Hash estable de una fila (FNV-1a de 32 bits sobre JSON con claves ordenadas). */
export function rowHash(row: object): string {
  const json = JSON.stringify(row, Object.keys(row).sort());
  let h = 0x811c9dc5;
  for (let k = 0; k < json.length; k++) {
    h ^= json.charCodeAt(k);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export interface SyncPlan<T> {
  upsert: (T & { hash: string })[];
  remove: string[];
}

/** Qué escribir: filas nuevas o cambiadas, y las que ya no vienen (y no estaban marcadas). */
export function planSync<T extends { id: string }>(existing: { id: string; hash: string; removed_at: string | null }[], incoming: T[]): SyncPlan<T> {
  const byId = new Map(existing.map((e) => [e.id, e]));
  const seen = new Set<string>();
  const upsert: (T & { hash: string })[] = [];
  for (const row of incoming) {
    seen.add(row.id);
    const hash = rowHash(row);
    const prev = byId.get(row.id);
    if (!prev || prev.hash !== hash || prev.removed_at) upsert.push({ ...row, hash });
  }
  const remove = existing.filter((e) => !seen.has(e.id) && !e.removed_at).map((e) => e.id);
  return { upsert, remove };
}

// --- Webhook ----------------------------------------------------------------

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Firma de Linear: HMAC-SHA256 en hex del cuerpo crudo con el secreto del webhook. */
export async function verifyLinearSignature(body: string, signature: string | null, secret: string): Promise<boolean> {
  if (!signature || !secret) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let k = 0; k < expected.length; k++) diff |= expected.charCodeAt(k) ^ signature.charCodeAt(k);
  return diff === 0;
}

/** Linear manda `webhookTimestamp` (ms): se rechazan los de más de un minuto. */
export function isFreshWebhook(timestampMs: unknown, nowMs: number, maxAgeMs = 60_000): boolean {
  return typeof timestampMs === "number" && Math.abs(nowMs - timestampMs) <= maxAgeMs;
}
