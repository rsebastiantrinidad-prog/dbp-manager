/** Validación de los ajustes de Config (funcional 12.4 y 13.6). Pura. */
import { parseNumber, type Errors, type Fields, type Result } from "@/lib/okr/forms";

export interface SettingsInput {
  reference_rate_usd_ars: number | null;
  weekly_worked_leads_goal: number;
  lead_stalled_days: number;
  kr_stale_days: number;
  yesno_warning_days: number;
  traffic_light_thresholds: { yellow: number; red: number };
}

export const SETTINGS_FIELDS = ["reference_rate_usd_ars", "weekly_worked_leads_goal", "lead_stalled_days", "kr_stale_days", "yesno_warning_days", "threshold_yellow", "threshold_red"];

const int = (v: string | null | undefined, min: number, max: number) => {
  const s = (v ?? "").trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n >= min && n <= max ? n : null;
};

export function parseSettings(f: Fields): Result<SettingsInput> {
  const errors: Errors = {};
  let rate: number | null = null;
  if ((f.reference_rate_usd_ars ?? "").trim()) {
    rate = parseNumber(f.reference_rate_usd_ars);
    if (rate == null || rate <= 0) errors.reference_rate_usd_ars = "Cotización inválida.";
  }
  const goal = int(f.weekly_worked_leads_goal, 0, 1000);
  if (goal == null) errors.weekly_worked_leads_goal = "Entre 0 y 1000.";
  const stalled = int(f.lead_stalled_days, 1, 365);
  if (stalled == null) errors.lead_stalled_days = "Entre 1 y 365 días.";
  const stale = int(f.kr_stale_days, 1, 90);
  if (stale == null) errors.kr_stale_days = "Entre 1 y 90 días.";
  const warning = int(f.yesno_warning_days, 0, 90);
  if (warning == null) errors.yesno_warning_days = "Entre 0 y 90 días.";
  const yellow = int(f.threshold_yellow, 0, 100);
  const red = int(f.threshold_red, 0, 100);
  if (yellow == null) errors.threshold_yellow = "Entre 0 y 100 puntos.";
  if (red == null) errors.threshold_red = "Entre 0 y 100 puntos.";
  else if (yellow != null && red <= yellow) errors.threshold_red = "Tiene que ser mayor que el umbral amarillo.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      reference_rate_usd_ars: rate,
      weekly_worked_leads_goal: goal!,
      lead_stalled_days: stalled!,
      kr_stale_days: stale!,
      yesno_warning_days: warning!,
      traffic_light_thresholds: { yellow: yellow!, red: red! },
    },
  };
}
