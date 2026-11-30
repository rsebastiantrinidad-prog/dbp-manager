/** Validación de riesgos y sectores (funcional 15.3 y 15.6). Pura. */
import { isIsoDate, type IsoDate } from "@/lib/time";
import type { Errors, Fields, Result } from "@/lib/okr/forms";
import { VERTICALS } from "@/lib/okr/forms";

const text = (v: string | null | undefined) => (v ?? "").trim();
const optional = (v: string | null | undefined, max = 1000) => text(v).slice(0, max) || null;
const level = (v: string | null | undefined) => {
  const n = Number(text(v));
  return Number.isInteger(n) && n >= 1 && n <= 3 ? n : null;
};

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

export const RISK_FORM_FIELDS = ["title", "description", "project_id", "probability", "impact", "owner", "mitigation", "review_date"] as const;

export function parseRisk(f: Fields, projectIds: string[]): Result<RiskInput> {
  const errors: Errors = {};
  const title = optional(f.title, 200);
  if (!title) errors.title = "Describí el riesgo en una línea.";
  const probability = level(f.probability);
  const impact = level(f.impact);
  if (probability == null) errors.probability = "De 1 a 3.";
  if (impact == null) errors.impact = "De 1 a 3.";
  const project = optional(f.project_id);
  if (project && !projectIds.includes(project)) errors.project_id = "Proyecto desconocido.";
  const review = optional(f.review_date);
  if (review && !isIsoDate(review)) errors.review_date = "Fecha inválida.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: { title: title!, description: optional(f.description), project_id: project, probability: probability!, impact: impact!, owner: optional(f.owner, 120), mitigation: optional(f.mitigation), review_date: review },
  };
}

export function parseRiskStatus(f: Fields): Result<{ status: "open" | "mitigated" | "closed"; reason: string | null }> {
  const status = text(f.status);
  if (status !== "open" && status !== "mitigated" && status !== "closed") return { ok: false, errors: { status: "Estado inválido." } };
  const reason = optional(f.reason, 500);
  if (status === "closed" && !reason) return { ok: false, errors: { reason: "Contá por qué se cierra." } };
  return { ok: true, value: { status, reason } };
}

export function parseSector(f: Fields): Result<{ vertical: string | null; weekly_goal: number | null }> {
  const errors: Errors = {};
  const vertical = optional(f.vertical);
  if (vertical && !(VERTICALS as readonly string[]).includes(vertical)) errors.vertical = "Vertical inválida.";
  const goalText = text(f.weekly_goal);
  const goal = goalText ? Number(goalText) : null;
  if (goal != null && !(Number.isInteger(goal) && goal >= 1 && goal <= 200)) errors.weekly_goal = "Entre 1 y 200 bloques.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { vertical, weekly_goal: goal } };
}
