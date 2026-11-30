import "server-only";
import { DEFAULT_OKR_SETTINGS, type OkrSettings } from "@/lib/okr/dash";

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
