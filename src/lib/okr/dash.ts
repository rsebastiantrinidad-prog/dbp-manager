/**
 * Arma lo que muestra el Dash a partir de las filas de la base (funcional 12.2 y
 * 12.3). Pura: la pantalla solo pinta lo que devuelve esta función.
 */
import { quarterBounds, type IsoDate, type Quarter } from "@/lib/time";
import {
  DEFAULT_KR_STALE_DAYS,
  DEFAULT_THRESHOLDS,
  DEFAULT_YESNO_WARNING_DAYS,
  expectedPace,
  isStale,
  krLight,
  krProgress,
  objectiveLight,
  objectiveProgress,
  type KrType,
  type Light,
  type Thresholds,
} from ".";
import type { Vertical } from "./forms";

export interface ObjectiveRow {
  id: string;
  quarter: string;
  title: string;
  vertical: Vertical;
  description: string | null;
  sort: number;
}

export interface KeyResultRow {
  id: string;
  objective_id: string;
  title: string;
  type: KrType;
  unit: string | null;
  start_value: number | null;
  target_value: number | null;
  current_value: number | null;
  is_done: number | boolean;
  target_date: string | null;
  thresholds: string | null;
  last_updated_at: string | null;
  sort: number;
  metric_key?: string | null;
}

export interface OkrSettings {
  thresholds: Thresholds;
  yesnoWarningDays: number;
  krStaleDays: number;
}

export const DEFAULT_OKR_SETTINGS: OkrSettings = {
  thresholds: DEFAULT_THRESHOLDS,
  yesnoWarningDays: DEFAULT_YESNO_WARNING_DAYS,
  krStaleDays: DEFAULT_KR_STALE_DAYS,
};

export interface KeyResultView extends KeyResultRow {
  is_done: boolean;
  progress: number | null;
  light: Light;
  /** KR manual sin actualizar hace más de N días (solo en el Q en curso). */
  stale: boolean;
  manual: boolean;
}

export interface ObjectiveView extends ObjectiveRow {
  progress: number | null;
  light: Light;
  keyResults: KeyResultView[];
}

export type AttentionKind = "kr_red" | "kr_stale";

export interface AttentionItem {
  kind: AttentionKind;
  id: string;
  title: string;
  detail: string;
}

export interface DashView {
  quarter: Quarter;
  isCurrent: boolean;
  pace: number;
  objectives: ObjectiveView[];
  attention: AttentionItem[];
}

function parseThresholds(json: string | null): Thresholds | undefined {
  if (!json) return undefined;
  try {
    const t = JSON.parse(json) as Partial<Thresholds>;
    return typeof t.yellow === "number" && typeof t.red === "number" ? { yellow: t.yellow, red: t.red } : undefined;
  } catch {
    return undefined;
  }
}

const bySort = <T extends { sort: number; title: string }>(a: T, b: T) => a.sort - b.sort || a.title.localeCompare(b.title, "es");

export function buildDashView(
  quarter: Quarter,
  today: IsoDate,
  objectives: ObjectiveRow[],
  keyResults: KeyResultRow[],
  settings: OkrSettings = DEFAULT_OKR_SETTINGS,
): DashView {
  const { start, end } = quarterBounds(quarter);
  const isCurrent = today >= start && today <= end;
  const pace = expectedPace(quarter, today);

  const views = [...objectives].sort(bySort).map((o): ObjectiveView => {
    const krs = keyResults
      .filter((k) => k.objective_id === o.id)
      .sort(bySort)
      .map((k): KeyResultView => {
        const kr = { ...k, is_done: Boolean(k.is_done) };
        const manual = kr.type !== "auto";
        return {
          ...kr,
          manual,
          progress: krProgress(kr),
          light: krLight(kr, quarter, today, {
            thresholds: parseThresholds(kr.thresholds) ?? settings.thresholds,
            warningDays: settings.yesnoWarningDays,
          }),
          stale: manual && isCurrent && !(kr.type === "yesno" && kr.is_done) && isStale(kr.last_updated_at, today, settings.krStaleDays),
        };
      });
    const progress = objectiveProgress(krs.map((k) => k.progress));
    return { ...o, keyResults: krs, progress, light: objectiveLight(progress, quarter, today, settings.thresholds) };
  });

  const attention: AttentionItem[] = [];
  for (const o of views) {
    for (const k of o.keyResults) {
      if (k.light === "red") attention.push({ kind: "kr_red", id: k.id, title: k.title, detail: `Atrasado · ${o.title}` });
    }
  }
  for (const o of views) {
    for (const k of o.keyResults) {
      if (k.stale) {
        attention.push({ kind: "kr_stale", id: k.id, title: k.title, detail: `Sin actualizar hace más de ${settings.krStaleDays} días` });
      }
    }
  }
  return { quarter, isCurrent, pace, objectives: views, attention };
}
