/**
 * Validación de los formularios de Comercial (funcional 13.3 y 13.7). Puras:
 * reciben los campos como texto y los catálogos vigentes.
 */
import { isIsoDate, type IsoDate } from "@/lib/time";
import { isCurrency, toCents, type Currency } from "@/lib/money";
import type { Errors, Fields, Result } from "@/lib/okr/forms";
import { INTERACTION_TYPES, type CatalogOption, type InteractionType, type LeadStatus, type Priority, type Stage } from ".";

const text = (v: string | null | undefined) => (v ?? "").trim();
const optional = (v: string | null | undefined, max = 500) => {
  const s = text(v);
  return s ? s.slice(0, max) : null;
};
const has = (options: { key: string }[], key: string) => options.some((o) => o.key === key);

export interface LeadCatalogs {
  stages: Stage[];
  origins: CatalogOption[];
  industries: CatalogOption[];
}

export interface LeadInput {
  company: string | null;
  contact_name: string | null;
  role: string | null;
  phone: string | null;
  email: string | null;
  industry_key: string | null;
  origin_key: string;
  origin_detail: string | null;
  pain: string | null;
  notes: string | null;
  value_amount: number | null;
  value_currency: Currency | null;
  probability: number | null;
  next_action_date: IsoDate | null;
  next_action_text: string | null;
  priority: Priority | null;
  tags: string[];
  address: string | null;
  maps_url: string | null;
}

export const LEAD_FIELDS = [
  "company",
  "contact_name",
  "role",
  "phone",
  "email",
  "industry_key",
  "origin_key",
  "origin_detail",
  "pain",
  "notes",
  "value_amount",
  "value_currency",
  "probability",
  "next_action_date",
  "next_action_text",
  "priority",
  "tags",
  "address",
  "maps_url",
] as const;

export function parseTags(input: string | null | undefined): string[] {
  const seen = new Set<string>();
  for (const raw of text(input).split(",")) {
    const tag = raw.trim().slice(0, 40);
    if (tag) seen.add(tag);
  }
  return [...seen].slice(0, 20);
}

/** Alta o edición de un lead. Alcanza con empresa o contacto; el origen es obligatorio. */
export function parseLead(f: Fields, catalogs: LeadCatalogs): Result<LeadInput> {
  const errors: Errors = {};
  const company = optional(f.company, 200);
  const contact = optional(f.contact_name, 200);
  if (!company && !contact) errors.company = "Cargá la empresa o el contacto.";

  const email = optional(f.email, 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Mail inválido.";

  const origin = text(f.origin_key);
  if (!origin) errors.origin_key = "Elegí de dónde vino el lead.";
  else if (!has(catalogs.origins, origin)) errors.origin_key = "Origen desconocido.";

  const industry = optional(f.industry_key);
  if (industry && !has(catalogs.industries, industry)) errors.industry_key = "Rubro desconocido.";

  let valueAmount: number | null = null;
  let valueCurrency: Currency | null = null;
  if (text(f.value_amount)) {
    valueAmount = toCents(text(f.value_amount));
    if (valueAmount == null || valueAmount < 0) errors.value_amount = "Monto inválido.";
    const currency = text(f.value_currency) || "ARS";
    if (!isCurrency(currency)) errors.value_currency = "Moneda inválida.";
    else valueCurrency = currency;
  }

  let probability: number | null = null;
  if (text(f.probability)) {
    probability = Number.parseInt(text(f.probability).replace("%", ""), 10);
    if (!Number.isInteger(probability) || probability < 0 || probability > 100) errors.probability = "Entre 0 y 100.";
  }

  const nextDate = optional(f.next_action_date);
  if (nextDate && !isIsoDate(nextDate)) errors.next_action_date = "Fecha inválida.";

  const priority = optional(f.priority);
  if (priority && !["high", "medium", "low"].includes(priority)) errors.priority = "Prioridad inválida.";

  const maps = optional(f.maps_url, 1000);
  if (maps && !/^https:\/\//.test(maps)) errors.maps_url = "Tiene que ser un enlace https.";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      company,
      contact_name: contact,
      role: optional(f.role, 200),
      phone: optional(f.phone, 60),
      email: email?.toLowerCase() ?? null,
      industry_key: industry,
      origin_key: origin,
      origin_detail: optional(f.origin_detail),
      pain: optional(f.pain, 2000),
      notes: optional(f.notes, 5000),
      value_amount: valueAmount,
      value_currency: valueCurrency,
      probability,
      next_action_date: nextDate,
      next_action_text: optional(f.next_action_text),
      priority: priority as Priority | null,
      tags: parseTags(f.tags),
      address: optional(f.address),
      maps_url: maps,
    },
  };
}

export interface InteractionInput {
  date: IsoDate;
  type: InteractionType;
  summary: string | null;
  /** Si viene, reemplaza la próxima acción del lead. */
  next_action_date: IsoDate | null;
  next_action_text: string | null;
}

export function parseInteraction(f: Fields, today: IsoDate): Result<InteractionInput> {
  const errors: Errors = {};
  const date = text(f.date) || today;
  if (!isIsoDate(date)) errors.date = "Fecha inválida.";
  else if (date > today) errors.date = "La interacción no puede ser futura.";
  const type = text(f.type);
  if (!(INTERACTION_TYPES as readonly string[]).includes(type)) errors.type = "Elegí el tipo.";
  const nextDate = optional(f.next_action_date);
  if (nextDate && !isIsoDate(nextDate)) errors.next_action_date = "Fecha inválida.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      date,
      type: type as InteractionType,
      summary: optional(f.summary, 2000),
      next_action_date: nextDate,
      next_action_text: optional(f.next_action_text),
    },
  };
}

/** Instante guardado de una interacción cargada por día: mediodía de Córdoba. */
export const interactionInstant = (date: IsoDate) => new Date(`${date}T12:00:00-03:00`).toISOString();

export interface StageChange {
  stage_key: string;
  status: LeadStatus;
  lost_reason: string | null;
}

/**
 * Cambio de etapa. Ganado y Perdido cierran el lead (Perdido pide motivo);
 * volver a una etapa abierta lo reactiva.
 */
export function parseStageChange(f: Fields, stages: Stage[]): Result<StageChange> {
  const key = text(f.stage_key);
  const stage = stages.find((s) => s.key === key);
  if (!stage) return { ok: false, errors: { stage_key: "Elegí una etapa." } };
  if (!stage.is_terminal) return { ok: true, value: { stage_key: key, status: "active", lost_reason: null } };
  const won = (stage.probability ?? 0) > 0;
  if (won) return { ok: true, value: { stage_key: key, status: "won", lost_reason: null } };
  const reason = optional(f.lost_reason);
  if (!reason) return { ok: false, errors: { lost_reason: "Contá por qué se perdió." } };
  return { ok: true, value: { stage_key: key, status: "lost", lost_reason: reason } };
}

export type PauseChange = { status: "paused"; paused_until: IsoDate } | { status: "active"; paused_until: null };

export function parsePause(f: Fields, today: IsoDate): Result<PauseChange> {
  if (text(f.action) === "resume") return { ok: true, value: { status: "active", paused_until: null } };
  const until = text(f.paused_until);
  if (!isIsoDate(until)) return { ok: false, errors: { paused_until: "Elegí la fecha para retomar." } };
  if (until <= today) return { ok: false, errors: { paused_until: "Tiene que ser una fecha futura." } };
  return { ok: true, value: { status: "paused", paused_until: until } };
}
