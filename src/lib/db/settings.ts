import "server-only";
import { getDb, nowIso } from ".";
import { changeLogStatements } from "./audit";
import { DEFAULT_OKR_SETTINGS, type OkrSettings } from "@/lib/okr/dash";
import { DEFAULT_STALLED_DAYS, DEFAULT_WEEKLY_GOAL } from "@/lib/commercial";
import { isCurrency, type Currency } from "@/lib/money";

export type SettingsMap = Record<string, unknown>;

export function settingsStatement(db: D1Database) {
  return db.prepare("SELECT key, value FROM settings");
}

export function toSettingsMap(rows: { key: string; value: string }[]): SettingsMap {
  const map: SettingsMap = {};
  for (const r of rows) {
    try {
      map[r.key] = JSON.parse(r.value);
    } catch {
      // Un valor roto no tumba la pantalla: se usa el valor por defecto.
    }
  }
  return map;
}

const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

export function okrSettings(map: SettingsMap): OkrSettings {
  const t = (map.traffic_light_thresholds ?? {}) as { yellow?: unknown; red?: unknown };
  return {
    thresholds: {
      yellow: num(t.yellow, DEFAULT_OKR_SETTINGS.thresholds.yellow),
      red: num(t.red, DEFAULT_OKR_SETTINGS.thresholds.red),
    },
    yesnoWarningDays: num(map.yesno_warning_days, DEFAULT_OKR_SETTINGS.yesnoWarningDays),
    krStaleDays: num(map.kr_stale_days, DEFAULT_OKR_SETTINGS.krStaleDays),
  };
}

export interface CommercialSettings {
  reference: Currency;
  rateUsdArs: number | null;
  stalledDays: number;
  weeklyGoal: number;
}

export function commercialSettings(map: SettingsMap): CommercialSettings {
  const rate = map.reference_rate_usd_ars;
  return {
    reference: isCurrency(map.reference_currency) ? map.reference_currency : "ARS",
    rateUsdArs: typeof rate === "number" && rate > 0 ? rate : null,
    stalledDays: num(map.lead_stalled_days, DEFAULT_STALLED_DAYS),
    weeklyGoal: num(map.weekly_worked_leads_goal, DEFAULT_WEEKLY_GOAL),
  };
}

/** Guarda los ajustes con su historial. */
export async function saveSettings(values: Record<string, unknown>, by: string): Promise<void> {
  const db = await getDb();
  const { results } = await settingsStatement(db).all<{ key: string; value: string }>();
  const before = Object.fromEntries(results.map((r) => [r.key, r.value]));
  const now = nowIso();
  const statements: D1PreparedStatement[] = [];
  for (const [key, value] of Object.entries(values)) {
    const json = JSON.stringify(value);
    if (before[key] === json) continue;
    statements.push(
      db
        .prepare(
          `INSERT INTO settings (key, value, created_at, updated_at, created_by, updated_by) VALUES (?, json(?), ?, ?, ?, ?)
           ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        )
        .bind(key, json, now, now, by, by),
      ...changeLogStatements(db, "setting", key, { value: before[key] ?? null }, { value: json }, ["value"], by),
    );
  }
  if (statements.length) await db.batch(statements);
}

export interface FinanceSettings {
  /** Tope anual de la categoría de monotributo, en centavos de pesos. */
  cap: number | null;
  capThresholds: { yellow: number; red: number };
  capMonthsWarning: number;
}

export function financeSettings(map: SettingsMap): FinanceSettings {
  const t = (map.cap_thresholds ?? {}) as { yellow?: unknown; red?: unknown };
  const cap = map.monotributo_cap;
  return {
    cap: typeof cap === "number" && cap > 0 ? cap : null,
    capThresholds: { yellow: num(t.yellow, 80), red: num(t.red, 95) },
    capMonthsWarning: num(map.cap_months_warning, 3),
  };
}
