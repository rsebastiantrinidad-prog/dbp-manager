/** Validación de métricas de piezas y metas por canal (funcional 16.6). Pura. */
import { isIsoDate, type IsoDate } from "@/lib/time";
import type { Errors, Fields, Result } from "@/lib/okr/forms";

const text = (v: string | null | undefined) => (v ?? "").trim();
const count = (v: string | null | undefined): number | null | undefined => {
  const s = text(v).replace(/\./g, "");
  if (!s) return null;
  return /^\d+$/.test(s) ? Number(s) : undefined;
};

export interface PieceMetricInput {
  measured_on: IsoDate;
  impressions: number | null;
  reactions: number | null;
  comments: number | null;
  shares: number | null;
}

export function parsePieceMetric(f: Fields, today: IsoDate): Result<PieceMetricInput> {
  const errors: Errors = {};
  const date = text(f.measured_on) || today;
  if (!isIsoDate(date)) errors.measured_on = "Fecha inválida.";
  else if (date > today) errors.measured_on = "No puede ser futura.";
  const values: Record<string, number | null> = {};
  for (const k of ["impressions", "reactions", "comments", "shares"]) {
    const v = count(f[k]);
    if (v === undefined) errors[k] = "Número entero.";
    else values[k] = v;
  }
  if (!Object.keys(errors).length && Object.values(values).every((v) => v == null)) errors.impressions = "Cargá al menos un número.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { measured_on: date, impressions: values.impressions, reactions: values.reactions, comments: values.comments, shares: values.shares } };
}

/** Metas semanales por canal: un campo por canal ("goal_LinkedIn"). */
export function parseChannelGoals(f: Fields, channels: string[]): Result<Record<string, number>> {
  const errors: Errors = {};
  const goals: Record<string, number> = {};
  for (const c of channels) {
    const v = count(f[`goal_${c}`]);
    if (v === undefined || (v != null && v > 50)) errors[`goal_${c}`] = "Entre 0 y 50.";
    else goals[c] = v ?? 0;
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: goals };
}
