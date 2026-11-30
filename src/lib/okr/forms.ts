/**
 * Validación de los formularios de objetivos, Key Results y actualizaciones
 * (funcional 12.4). Puras: reciben los campos como texto y devuelven el valor
 * limpio o los errores en español, por campo.
 */
import { isIsoDate, isQuarter, type IsoDate, type Quarter } from "@/lib/time";
import { toCents } from "@/lib/money";
import type { KrType } from ".";

export const VERTICALS = ["comercial", "marketing", "operaciones", "finanzas", "transversal"] as const;
export type Vertical = (typeof VERTICALS)[number];

export const VERTICAL_LABEL: Record<Vertical, string> = {
  comercial: "Comercial",
  marketing: "Marketing",
  operaciones: "Operaciones",
  finanzas: "Finanzas",
  transversal: "Transversal",
};

/** En el MVP-1 los KR automáticos todavía no tienen métricas (llegan en el MVP-3). */
export const KR_TYPE_LABEL: Record<KrType, string> = {
  numeric: "Numérico",
  yesno: "Sí/no",
  auto: "Automático",
};

export type Fields = Record<string, string | null | undefined>;
export type Errors = Record<string, string>;
export type Result<T> = { ok: true; value: T } | { ok: false; errors: Errors };

const text = (v: string | null | undefined) => (v ?? "").trim();
const optional = (v: string | null | undefined) => text(v) || null;

/** Número escrito por una persona ("12.000.000", "1,5", "40"). */
export function parseNumber(input: string | null | undefined): number | null {
  const s = text(input);
  if (!s) return null;
  const cents = toCents(s.replace(/%$/, ""));
  return cents == null ? null : cents / 100;
}

export interface ObjectiveInput {
  quarter: Quarter;
  title: string;
  vertical: Vertical;
  description: string | null;
  sort: number;
}

export function parseObjective(f: Fields): Result<ObjectiveInput> {
  const errors: Errors = {};
  const title = text(f.title);
  const quarter = text(f.quarter);
  const vertical = text(f.vertical);
  if (!title) errors.title = "Escribí el objetivo.";
  else if (title.length > 200) errors.title = "Máximo 200 caracteres.";
  if (!isQuarter(quarter)) errors.quarter = "Elegí un Q válido.";
  if (!(VERTICALS as readonly string[]).includes(vertical)) errors.vertical = "Elegí la vertical.";
  const sort = text(f.sort) ? Number.parseInt(text(f.sort), 10) : 0;
  if (Number.isNaN(sort)) errors.sort = "El orden es un número.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: { quarter: quarter as Quarter, title, vertical: vertical as Vertical, description: optional(f.description), sort },
  };
}

export interface KeyResultInput {
  title: string;
  type: KrType;
  /** Solo en los automáticos: métrica del catálogo de la que toma el valor. */
  metric_key: string | null;
  unit: string | null;
  start_value: number | null;
  target_value: number | null;
  target_date: IsoDate | null;
  sort: number;
}

export function parseKeyResult(f: Fields, metricKeys: string[] = []): Result<KeyResultInput> {
  const errors: Errors = {};
  const title = text(f.title);
  const type = text(f.type);
  if (!title) errors.title = "Escribí el Key Result.";
  else if (title.length > 200) errors.title = "Máximo 200 caracteres.";
  if (type !== "numeric" && type !== "yesno" && type !== "auto") errors.type = "Elegí el tipo.";
  const metric = text(f.metric_key);
  if (type === "auto" && !metricKeys.includes(metric)) errors.metric_key = "Elegí la métrica.";

  let start: number | null = null;
  let target: number | null = null;
  if (type === "numeric" || type === "auto") {
    start = parseNumber(f.start_value);
    target = parseNumber(f.target_value);
    if (start == null) errors.start_value = "Cargá el valor inicial.";
    if (target == null) errors.target_value = "Cargá la meta.";
    else if (start != null && start === target) errors.target_value = "La meta tiene que ser distinta del valor inicial.";
  }
  const targetDate = optional(f.target_date);
  if (targetDate && !isIsoDate(targetDate)) errors.target_date = "Fecha inválida.";
  const sort = text(f.sort) ? Number.parseInt(text(f.sort), 10) : 0;
  if (Number.isNaN(sort)) errors.sort = "El orden es un número.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      title,
      type: type as KrType,
      metric_key: type === "auto" ? metric : null,
      unit: type !== "yesno" ? optional(f.unit) : null,
      start_value: start,
      target_value: target,
      target_date: type === "yesno" ? targetDate : null,
      sort,
    },
  };
}

export type KrUpdateInput = { value: number; is_done: null; note: string | null } | { value: null; is_done: boolean; note: string | null };

/** Actualización de un KR manual: un valor (numérico) o cumplido/no (sí/no). */
export function parseKrUpdate(type: KrType, f: Fields): Result<KrUpdateInput> {
  const note = optional(f.note);
  if (type === "auto") return { ok: false, errors: { value: "Los KR automáticos se calculan solos." } };
  if (type === "yesno") return { ok: true, value: { value: null, is_done: text(f.is_done) === "1", note } };
  const value = parseNumber(f.value);
  if (value == null) return { ok: false, errors: { value: "Cargá un número." } };
  return { ok: true, value: { value, is_done: null, note } };
}
