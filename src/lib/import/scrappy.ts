/**
 * Importación de "Mis prospectos" de Scrappy (funcional 13.7, spec técnico 11).
 * Scrappy es el radar: el seguimiento se lleva en el manager. Al reimportar,
 * solo se actualizan los datos que vienen de Scrappy (contacto vacío, dirección,
 * Maps y puntaje); la etapa, el estado y la próxima acción no se tocan.
 */
import { addDays, isIsoDate, type IsoDate } from "@/lib/time";
import type { CatalogOption, LeadStatus, Priority } from "@/lib/commercial";
import { parseCsv } from "./csv";

export const SCRAPPY_REQUIRED = ["id", "name"];

export interface ImportedLead {
  external_id: string;
  company: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  industry_label: string | null;
  origin_detail: string | null;
  stage_key: string;
  status: LeadStatus;
  paused_until: IsoDate | null;
  lost_reason: string | null;
  priority: Priority | null;
  tags: string[];
  next_action_date: IsoDate | null;
  next_action_text: string | null;
  address: string | null;
  maps_url: string | null;
  scrappy_score: number | null;
  scrappy_rating: number | null;
  scrappy_reviews: number | null;
  /** Fila del CSV (contando el encabezado como 1), para los avisos. */
  line: number;
}

export interface SkippedRow {
  line: number;
  name: string;
  reason: string;
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

/** Columna de Scrappy (por clave o etiqueta) → etapa y estado del manager. */
const STATUS_MAP: Record<string, { stage_key: string; status: LeadStatus }> = {
  pendiente: { stage_key: "prospecto", status: "active" },
  contactado: { stage_key: "contactado", status: "active" },
  propuesta: { stage_key: "propuesta", status: "active" },
  "propuesta enviada": { stage_key: "propuesta", status: "active" },
  cerrado: { stage_key: "ganado", status: "won" },
  rechazado: { stage_key: "perdido", status: "lost" },
  freezado: { stage_key: "prospecto", status: "paused" },
};

export const PRIORITY_MAP: Record<string, Priority> = { alta: "high", media: "medium", baja: "low" };

const num = (v: string | undefined) => {
  if (!v) return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

const list = (v: string | undefined) =>
  (v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

export interface MapResult {
  leads: ImportedLead[];
  skipped: SkippedRow[];
  warnings: string[];
}

/** Traduce las filas del CSV de Scrappy a leads del manager. */
export function mapScrappyRows(rows: Record<string, string>[], today: IsoDate): MapResult {
  const leads: ImportedLead[] = [];
  const skipped: SkippedRow[] = [];
  const unknownStatuses = new Set<string>();
  const seen = new Set<string>();

  rows.forEach((r, i) => {
    const line = i + 2;
    const name = r.name?.trim() ?? "";
    if (!r.id || !name) {
      skipped.push({ line, name: name || "(sin nombre)", reason: "Falta el id o el nombre" });
      return;
    }
    const external = `scrappy:${r.id}`;
    if (seen.has(external)) {
      skipped.push({ line, name, reason: "Repetido en el archivo" });
      return;
    }
    seen.add(external);

    const statusKey = norm(r.status || r.status_label || "pendiente");
    const labelKey = norm(r.status_label || "");
    let mapped = STATUS_MAP[statusKey] ?? STATUS_MAP[labelKey];
    if (!mapped) {
      unknownStatuses.add(r.status_label || r.status);
      mapped = STATUS_MAP.pendiente;
    }

    const nextContact = isIsoDate(r.next_contact?.slice(0, 10)) ? r.next_contact.slice(0, 10) : null;
    const paused = mapped.status === "paused";
    const pausedUntil = paused ? (nextContact && nextContact > today ? nextContact : addDays(today, 30)) : null;

    const mails = list(r.mails);
    const otherContacts = list(r.otros_contactos);
    const noteParts = [
      r.note ? `Nota de Scrappy${r.note_at ? ` (${r.note_at.slice(0, 10)})` : ""}: ${r.note}` : null,
      mails.length > 1 ? `Otros mails: ${mails.slice(1).join(", ")}` : null,
      otherContacts.length ? `Otros contactos: ${otherContacts.join(", ")}` : null,
      r.instagram ? `Instagram: ${r.instagram}` : null,
      r.raw_website ? `Web: ${r.raw_website}` : null,
    ].filter(Boolean);

    const score = num(r.lead_score);
    const priority = PRIORITY_MAP[norm(r.priority ?? "")] ?? null;

    leads.push({
      external_id: external,
      company: name.slice(0, 200),
      phone: r.phone?.trim() || null,
      email: mails[0] ?? null,
      notes: noteParts.length ? noteParts.join("\n") : null,
      industry_label: (r.detected_category || r.query_category || "").trim() || null,
      origin_detail: r.list_name?.trim() || null,
      stage_key: mapped.stage_key,
      status: mapped.status,
      paused_until: pausedUntil,
      lost_reason: mapped.status === "lost" ? "Rechazado en Scrappy" : null,
      priority,
      tags: list(r.tags).slice(0, 20),
      next_action_date: paused ? null : nextContact,
      next_action_text: !paused && nextContact ? "Recontactar (fecha de Scrappy)" : null,
      address: r.address?.trim() || null,
      maps_url: r.maps_url?.startsWith("https://") ? r.maps_url : null,
      scrappy_score: score == null ? null : Math.max(0, Math.min(100, Math.round(score))),
      scrappy_rating: num(r.rating),
      scrappy_reviews: num(r.reviews_count) == null ? null : Math.round(num(r.reviews_count)!),
      line,
    });
  });

  const warnings = [...unknownStatuses].map((s) => `Columna de Scrappy desconocida «${s}»: esos prospectos entran como Prospecto.`);
  return { leads, skipped, warnings };
}

// ---------------------------------------------------------------------------
// Coincidencias y cambios
// ---------------------------------------------------------------------------

export interface ExistingLead {
  id: string;
  external_id: string | null;
  company: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  maps_url: string | null;
  scrappy_score: number | null;
  scrappy_rating: number | null;
  scrappy_reviews: number | null;
}

/** Busca el lead existente: por id de Scrappy y, si falta, por empresa y teléfono. */
export function matchExisting(lead: ImportedLead, existing: ExistingLead[]): ExistingLead | null {
  const byExternal = existing.find((e) => e.external_id === lead.external_id);
  if (byExternal) return byExternal;
  const phone = digits(lead.phone);
  if (!phone) return null;
  const company = norm(lead.company);
  return existing.find((e) => e.external_id == null && e.company != null && norm(e.company) === company && digits(e.phone) === phone) ?? null;
}

export interface FieldDiff {
  field: keyof ExistingLead;
  from: string | number | null;
  to: string | number | null;
}

/** Cambios que trae Scrappy sobre un lead que ya existe (solo datos de Scrappy). */
export function diffLead(existing: ExistingLead, lead: ImportedLead): FieldDiff[] {
  const changes: FieldDiff[] = [];
  const set = (field: keyof ExistingLead, to: string | number | null, onlyIfEmpty = false) => {
    const from = existing[field] as string | number | null;
    if (to == null || from === to) return;
    if (onlyIfEmpty && from != null && from !== "") return;
    changes.push({ field, from, to });
  };
  set("external_id", lead.external_id, true);
  set("phone", lead.phone, true);
  set("email", lead.email, true);
  set("address", lead.address);
  set("maps_url", lead.maps_url);
  set("scrappy_score", lead.scrappy_score);
  set("scrappy_rating", lead.scrappy_rating);
  set("scrappy_reviews", lead.scrappy_reviews);
  return changes;
}

// ---------------------------------------------------------------------------
// Rubros
// ---------------------------------------------------------------------------

export const slugKey = (label: string) =>
  norm(label)
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || "otro";

/** Rubro del catálogo para una categoría de Scrappy, o la clave nueva a crear. */
export function resolveIndustry(label: string | null, industries: CatalogOption[]): { key: string | null; isNew: boolean } {
  if (!label) return { key: null, isNew: false };
  const n = norm(label);
  const found = industries.find((o) => norm(o.label) === n || o.key === slugKey(label));
  return found ? { key: found.key, isNew: false } : { key: slugKey(label), isNew: true };
}

// ---------------------------------------------------------------------------
// Plan de importación (vista previa)
// ---------------------------------------------------------------------------

export interface ImportPlan {
  create: (ImportedLead & { industry_key: string | null })[];
  update: { id: string; name: string; changes: FieldDiff[] }[];
  skipped: SkippedRow[];
  newIndustries: { key: string; label: string }[];
  warnings: string[];
  missingColumns: string[];
  total: number;
}

export function buildImportPlan(text: string, existing: ExistingLead[], industries: CatalogOption[], today: IsoDate): ImportPlan {
  const { headers, rows } = parseCsv(text);
  const missingColumns = SCRAPPY_REQUIRED.filter((c) => !headers.includes(c));
  if (missingColumns.length) {
    return { create: [], update: [], skipped: [], newIndustries: [], warnings: [], missingColumns, total: rows.length };
  }
  const mapped = mapScrappyRows(rows, today);
  const plan: ImportPlan = { create: [], update: [], skipped: [...mapped.skipped], newIndustries: [], warnings: mapped.warnings, missingColumns: [], total: rows.length };
  const newIndustries = new Map<string, string>();

  for (const lead of mapped.leads) {
    const match = matchExisting(lead, existing);
    if (match) {
      const changes = diffLead(match, lead);
      if (changes.length) plan.update.push({ id: match.id, name: lead.company, changes });
      else plan.skipped.push({ line: lead.line, name: lead.company, reason: "Ya existe, sin cambios" });
      continue;
    }
    const industry = resolveIndustry(lead.industry_label, industries);
    if (industry.isNew && industry.key && lead.industry_label) newIndustries.set(industry.key, lead.industry_label);
    plan.create.push({ ...lead, industry_key: industry.key });
  }
  plan.newIndustries = [...newIndustries].map(([key, label]) => ({ key, label }));
  return plan;
}
