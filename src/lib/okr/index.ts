/**
 * Reglas de objetivos y Key Results (funcional, sección 12.3). Funciones puras:
 * reciben datos y "hoy" en Córdoba, devuelven un valor. Los avances van en
 * puntos de 0 a 100.
 */
import { daysBetween, quarterBounds, todayCordoba, type IsoDate, type Quarter } from "@/lib/time";

export type Light = "green" | "yellow" | "red" | "neutral";

export const LIGHT_LABEL: Record<Light, string> = {
  green: "En camino",
  yellow: "En riesgo",
  red: "Atrasado",
  neutral: "Pendiente",
};

export interface Thresholds {
  /** Brecha máxima (en puntos) para seguir en verde. */
  yellow: number;
  /** Brecha máxima (en puntos) para seguir en amarillo. Más que esto es rojo. */
  red: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = { yellow: 10, red: 25 };
export const DEFAULT_YESNO_WARNING_DAYS = 14;
export const DEFAULT_KR_STALE_DAYS = 7;

export type KrType = "numeric" | "yesno" | "auto";

export interface KrInput {
  type: KrType;
  start_value: number | null;
  target_value: number | null;
  /** Valor actual (en los automáticos, el de la métrica asociada). */
  current_value: number | null;
  is_done: boolean;
}

const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));

/**
 * Avance de un KR: (actual − inicial) / (meta − inicial), entre 0 y 100.
 * Sirve para metas decrecientes. Sin datos suficientes devuelve null.
 */
export function krProgress(kr: KrInput): number | null {
  if (kr.type === "yesno") return kr.is_done ? 100 : 0;
  const { start_value: start, target_value: target, current_value: current } = kr;
  if (start == null || target == null || current == null) return null;
  if (target === start) return current === target ? 100 : 0;
  return clamp(((current - start) / (target - start)) * 100);
}

/** Promedio simple del avance de sus KR (los que tienen avance). */
export function objectiveProgress(progresses: (number | null)[]): number | null {
  const values = progresses.filter((p): p is number => p != null);
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Ritmo esperado del Q: días transcurridos / días totales, de 0 a 100. */
export function expectedPace(quarter: Quarter, today: IsoDate): number {
  const { start, end } = quarterBounds(quarter);
  const total = daysBetween(start, end) + 1;
  const elapsed = daysBetween(start, today) + 1;
  return clamp((elapsed / total) * 100);
}

/**
 * Semáforo numérico: brecha = ritmo esperado − avance real.
 * Verde hasta `yellow` puntos, amarillo hasta `red`, rojo por encima.
 */
export function trafficLight(progress: number | null, expected: number, thresholds: Thresholds = DEFAULT_THRESHOLDS): Light {
  if (progress == null) return "neutral";
  const gap = expected - progress;
  if (gap <= thresholds.yellow) return "green";
  if (gap <= thresholds.red) return "yellow";
  return "red";
}

/**
 * Semáforo de un KR sí/no. Cumplido: verde. Vencido: rojo. Faltan `warningDays`
 * o menos: amarillo. Si no, neutro ("Pendiente").
 */
export function yesNoLight(isDone: boolean, targetDate: IsoDate, today: IsoDate, warningDays = DEFAULT_YESNO_WARNING_DAYS): Light {
  if (isDone) return "green";
  const left = daysBetween(today, targetDate);
  if (left < 0) return "red";
  if (left <= warningDays) return "yellow";
  return "neutral";
}

/** Semáforo de un KR según su tipo. La fecha objetivo por defecto es el fin del Q. */
export function krLight(
  kr: KrInput & { target_date: IsoDate | null },
  quarter: Quarter,
  today: IsoDate,
  opts: { thresholds?: Thresholds; warningDays?: number } = {},
): Light {
  if (kr.type === "yesno") {
    return yesNoLight(kr.is_done, kr.target_date ?? quarterBounds(quarter).end, today, opts.warningDays);
  }
  return trafficLight(krProgress(kr), expectedPace(quarter, today), opts.thresholds);
}

/** Semáforo del objetivo, con el promedio de sus KR contra el ritmo del Q. */
export function objectiveLight(progress: number | null, quarter: Quarter, today: IsoDate, thresholds?: Thresholds): Light {
  return trafficLight(progress, expectedPace(quarter, today), thresholds);
}

/** KR manual sin actualizar hace más de `days` días. Sin actualizaciones cuenta como desactualizado. */
export function isStale(lastUpdatedAt: string | null, today: IsoDate, days = DEFAULT_KR_STALE_DAYS): boolean {
  if (!lastUpdatedAt) return true;
  const last = todayCordoba(new Date(lastUpdatedAt));
  return daysBetween(last, today) > days;
}
