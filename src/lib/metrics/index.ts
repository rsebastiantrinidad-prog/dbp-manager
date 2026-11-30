/**
 * Catálogo fijo de métricas del MVP (spec técnico 3: "Métricas"). La meta y el
 * anclaje se editan en Config; el constructor guiado llega en el MVP-4.
 * Funciones puras: calculan sobre filas ya leídas.
 */
import { addDays, quarterBounds, quarterOf, type IsoDate } from "@/lib/time";
import { expectedPace, trafficLight, type Light, type Thresholds } from "@/lib/okr";
import type { Currency } from "@/lib/money";
import {
  dayOf,
  inPeriod,
  isFollowUpOverdue,
  stageConversion,
  weekPeriod,
  weightedPipeline,
  workedLeadIds,
  type InteractionRow,
  type LeadSummary,
  type Period,
  type Stage,
  type StageHistoryRow,
} from "@/lib/commercial";

export type MetricFormat = "count" | "money" | "percent";
export type MetricPeriod = "week" | "quarter" | "now";

export interface MetricDefinition {
  key: string;
  label: string;
  vertical: "comercial";
  format: MetricFormat;
  /** "up": más es mejor. "down": menos es mejor. */
  direction: "up" | "down";
  period: MetricPeriod;
  help: string;
}

export const METRICS: MetricDefinition[] = [
  { key: "leads_new_week", label: "Leads nuevos", vertical: "comercial", format: "count", direction: "up", period: "week", help: "Leads dados de alta esta semana" },
  { key: "leads_worked_week", label: "Leads trabajados", vertical: "comercial", format: "count", direction: "up", period: "week", help: "Leads con al menos una interacción esta semana" },
  { key: "meetings_week", label: "Reuniones", vertical: "comercial", format: "count", direction: "up", period: "week", help: "Interacciones de tipo reunión esta semana" },
  { key: "proposals_quarter", label: "Propuestas del Q", vertical: "comercial", format: "count", direction: "up", period: "quarter", help: "Propuestas enviadas en el Q" },
  { key: "pipeline_weighted", label: "Pipeline ponderado", vertical: "comercial", format: "money", direction: "up", period: "now", help: "Valor × probabilidad de los leads activos" },
  { key: "conversion_meeting_proposal", label: "Reunión → propuesta", vertical: "comercial", format: "percent", direction: "up", period: "quarter", help: "Leads que pasaron de Reunión a una etapa más avanzada en el Q" },
  { key: "followups_overdue", label: "Seguimientos vencidos", vertical: "comercial", format: "count", direction: "down", period: "now", help: "Leads activos con la próxima acción vencida" },
];

export const DEFAULT_PINNED = ["leads_new_week", "leads_worked_week", "meetings_week", "proposals_quarter", "pipeline_weighted", "followups_overdue"];
export const MAX_PINNED = 8;

export const metricByKey = (key: string) => METRICS.find((m) => m.key === key);

export interface MetricValue {
  value: number | null;
  /** Valor del período anterior, para la variación. */
  previous: number | null;
  currency?: Currency;
  /** Aviso corto (por ejemplo, falta la cotización). */
  note?: string;
}

export interface CommercialInput {
  leads: LeadSummary[];
  interactions: InteractionRow[];
  history: StageHistoryRow[];
  stages: Stage[];
  reference: Currency;
  rateUsdArs: number | null;
}

/** Desde qué día hay que leer interacciones e historial para calcular todo. */
export function metricsReadFrom(today: IsoDate): IsoDate {
  const prevWeek = addDays(weekPeriod(today).start, -7);
  const qStart = quarterBounds(quarterOf(today)).start;
  return prevWeek < qStart ? prevWeek : qStart;
}

export function computeCommercialMetrics(input: CommercialInput, today: IsoDate): Record<string, MetricValue> {
  const week = weekPeriod(today);
  const prevWeek: Period = { start: addDays(week.start, -7), end: addDays(week.start, -1) };
  const quarter = quarterBounds(quarterOf(today));
  const countIn = (p: Period, type?: InteractionRow["type"]) =>
    input.interactions.filter((i) => (!type || i.type === type) && inPeriod(dayOf(i.at), p)).length;
  const newIn = (p: Period) => input.leads.filter((l) => inPeriod(dayOf(l.created_at), p)).length;
  const pipeline = weightedPipeline(input.leads, input.stages, input.reference, input.rateUsdArs);
  const conversion = stageConversion(input.history, input.stages, "reunion", quarter);

  return {
    leads_new_week: { value: newIn(week), previous: newIn(prevWeek) },
    leads_worked_week: { value: workedLeadIds(input.interactions, week).size, previous: workedLeadIds(input.interactions, prevWeek).size },
    meetings_week: { value: countIn(week, "meeting"), previous: countIn(prevWeek, "meeting") },
    proposals_quarter: { value: countIn(quarter, "proposal"), previous: null },
    pipeline_weighted: {
      value: pipeline.cents,
      previous: null,
      currency: pipeline.currency,
      note: pipeline.missingRate ? `${pipeline.missingRate} lead${pipeline.missingRate === 1 ? "" : "s"} en otra moneda sin cotización` : undefined,
    },
    conversion_meeting_proposal: {
      value: conversion.rate,
      previous: null,
      note: conversion.reached ? `${conversion.converted} de ${conversion.reached}` : undefined,
    },
    followups_overdue: { value: input.leads.filter((l) => isFollowUpOverdue(l, today)).length, previous: null },
  };
}

/** Ritmo esperado del período de la métrica, de 0 a 100. */
function periodPace(def: MetricDefinition, today: IsoDate): number {
  if (def.period === "quarter") return expectedPace(quarterOf(today), today);
  if (def.period === "week") {
    const start = weekPeriod(today).start;
    const elapsed = Math.round((Date.parse(today) - Date.parse(start)) / 86_400_000) + 1;
    return (elapsed / 7) * 100;
  }
  return 100;
}

/**
 * Semáforo de una métrica: solo si tiene meta (si no, neutro). "Más es mejor"
 * compara el avance contra el ritmo del período; "menos es mejor" está en
 * verde mientras no supere la meta.
 */
export function metricLight(def: MetricDefinition, value: number | null, target: number | null, today: IsoDate, thresholds?: Thresholds): Light {
  if (value == null || target == null) return "neutral";
  if (def.direction === "down") return value <= target ? "green" : "red";
  if (target <= 0) return "green";
  return trafficLight(Math.min(100, (value / target) * 100), periodPace(def, today), thresholds);
}
