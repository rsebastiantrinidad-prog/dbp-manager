/**
 * Catálogo fijo de métricas del MVP (spec técnico 3: "Métricas"). La meta y el
 * anclaje se editan en Config; el constructor guiado llega en el MVP-4.
 * Funciones puras: calculan sobre filas ya leídas.
 */
import { addDays, quarterBounds, quarterOf, type IsoDate } from "@/lib/time";
import { expectedPace, trafficLight, type Light, type Thresholds } from "@/lib/okr";
import type { Currency } from "@/lib/money";
import { activeProjects, deliverables, isOpenRisk, riskLevel, type FocusRow, type Milestone, type Project, type Risk } from "@/lib/ops";
import { avgInteractions, isLatePiece, isPublishedIn, isUnmeasured, latestMetrics, planCompliance, weeklyByChannel, type Piece, type PieceMetric } from "@/lib/marketing";
import {
  accountBalances,
  avgMonthlySpend,
  capStatus,
  collectedIn,
  expensesIn,
  invoicedIn,
  monthBounds,
  monthOf,
  overdue,
  resultIn,
  runway,
  totalCash,
  addMonths,
  type Account,
  type Tx,
} from "@/lib/finance";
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

export type MetricFormat = "count" | "money" | "percent" | "months";
export type MetricPeriod = "week" | "month" | "quarter" | "now";

export interface MetricDefinition {
  key: string;
  label: string;
  vertical: "comercial" | "finanzas" | "operaciones" | "marketing";
  /** Solo la ve un admin (Finanzas). */
  adminOnly?: boolean;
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
  { key: "invoiced_month", label: "Facturado del mes", vertical: "finanzas", adminOnly: true, format: "money", direction: "up", period: "month", help: "Ingresos con factura, por fecha de factura" },
  { key: "collected_month", label: "Cobrado del mes", vertical: "finanzas", adminOnly: true, format: "money", direction: "up", period: "month", help: "Ingresos cobrados, por fecha de cobro" },
  { key: "expenses_month", label: "Egresos del mes", vertical: "finanzas", adminOnly: true, format: "money", direction: "down", period: "month", help: "Egresos pagados, con retiros del dueño" },
  { key: "result_month", label: "Resultado del mes", vertical: "finanzas", adminOnly: true, format: "money", direction: "up", period: "month", help: "Cobrado menos egresos, sin retiros del dueño" },
  { key: "cash", label: "Caja", vertical: "finanzas", adminOnly: true, format: "money", direction: "up", period: "now", help: "Saldo de todas las cuentas, en pesos" },
  { key: "runway", label: "Runway", vertical: "finanzas", adminOnly: true, format: "months", direction: "up", period: "now", help: "Meses que alcanza la caja al gasto promedio" },
  { key: "cap_used", label: "Tope de monotributo", vertical: "finanzas", adminOnly: true, format: "percent", direction: "down", period: "now", help: "Facturado de los últimos 12 meses sobre el tope" },
  { key: "projects_active", label: "Proyectos activos", vertical: "operaciones", format: "count", direction: "up", period: "now", help: "Proyectos en curso en Linear" },
  { key: "projects_late", label: "Proyectos atrasados", vertical: "operaciones", format: "count", direction: "down", period: "now", help: "En curso y con la fecha límite vencida" },
  { key: "deliverables_overdue", label: "Entregables vencidos", vertical: "operaciones", format: "count", direction: "down", period: "now", help: "Hitos sin completar con fecha vencida" },
  { key: "deliverables_soon", label: "Entregables próximos", vertical: "operaciones", format: "count", direction: "up", period: "now", help: "Hitos sin completar en los próximos días" },
  { key: "focus_blocks_week", label: "Bloques de foco", vertical: "operaciones", format: "count", direction: "up", period: "week", help: "Bloques de PoM de la semana, todos los sectores" },
  { key: "risks_open", label: "Riesgos abiertos", vertical: "operaciones", format: "count", direction: "down", period: "now", help: "Riesgos en estado abierto" },
  { key: "risks_high", label: "Riesgos altos", vertical: "operaciones", format: "count", direction: "down", period: "now", help: "Abiertos con probabilidad × impacto de 6 a 9" },
  { key: "pieces_published_week", label: "Piezas publicadas", vertical: "marketing", format: "count", direction: "up", period: "week", help: "Piezas publicadas esta semana" },
  { key: "plan_compliance_week", label: "Cumplimiento del plan", vertical: "marketing", format: "percent", direction: "up", period: "week", help: "Publicadas / meta de la semana" },
  { key: "pieces_late", label: "Piezas atrasadas", vertical: "marketing", format: "count", direction: "down", period: "now", help: "Planificadas para antes de hoy y sin publicar" },
  { key: "interactions_per_piece", label: "Interacciones por pieza", vertical: "marketing", format: "count", direction: "up", period: "month", help: "Promedio de las piezas medidas publicadas este mes" },
  { key: "pieces_unmeasured", label: "Piezas sin medir", vertical: "marketing", format: "count", direction: "down", period: "now", help: "Publicadas hace más de 7 días sin métricas" },
  { key: "collections_overdue", label: "Cobros vencidos", vertical: "finanzas", adminOnly: true, format: "count", direction: "down", period: "now", help: "Ingresos pendientes con fecha esperada vencida" },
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
  if (def.period === "month") {
    const day = Number(today.slice(8, 10));
    const [y, m] = today.slice(0, 7).split("-").map(Number);
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return (day / days) * 100;
  }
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

// ---------------------------------------------------------------------------
// Finanzas
// ---------------------------------------------------------------------------


export interface FinanceInput {
  accounts: Account[];
  transactions: Tx[];
  rateUsdArs: number | null;
  cap: number | null;
  capThresholds?: { yellow: number; red: number };
}

export function computeFinanceMetrics(input: FinanceInput, today: IsoDate): Record<string, MetricValue> {
  const month = monthBounds(monthOf(today));
  const prev = monthBounds(addMonths(monthOf(today), -1));
  const txs = input.transactions;
  const cash = totalCash(accountBalances(input.accounts, txs), input.rateUsdArs);
  const spend = avgMonthlySpend(txs, today);
  const cap = capStatus(txs, today, input.cap, input.capThresholds);
  const late = overdue(txs, today, "income");
  return {
    invoiced_month: { value: invoicedIn(txs, month), previous: invoicedIn(txs, prev), currency: "ARS" },
    collected_month: { value: collectedIn(txs, month), previous: collectedIn(txs, prev), currency: "ARS" },
    expenses_month: { value: expensesIn(txs, month), previous: expensesIn(txs, prev), currency: "ARS" },
    result_month: { value: resultIn(txs, month), previous: resultIn(txs, prev), currency: "ARS" },
    cash: { value: cash.cents, previous: null, currency: "ARS", note: cash.missingRate ? "Sin cotización: no suma dólares" : undefined },
    runway: { value: runway(cash.cents, spend), previous: null, note: spend ? undefined : "Sin gastos de 3 meses completos" },
    cap_used: { value: cap.pct, previous: null, note: input.cap ? undefined : "Cargá el tope en Config" },
    collections_overdue: { value: late.length, previous: null, note: late.length ? `$ ${new Intl.NumberFormat("es-AR").format(Math.round(late.reduce((s, t) => s + t.amount_ars, 0) / 100))}` : undefined },
  };
}

// ---------------------------------------------------------------------------
// Operaciones y Marketing
// ---------------------------------------------------------------------------

export interface OpsInput {
  projects: Project[];
  milestones: Milestone[];
  risks: Risk[];
  focus: FocusRow[];
  deliverableWindow: number;
}

export function computeOpsMetrics(input: OpsInput, today: IsoDate): Record<string, MetricValue> {
  const active = activeProjects(input.projects, input.milestones, today);
  const d = deliverables(input.projects, input.milestones, today, input.deliverableWindow);
  const week = weekPeriod(today);
  const prevWeek = { start: addDays(week.start, -7), end: addDays(week.start, -1) };
  const blocks = (p: { start: IsoDate; end: IsoDate }) => input.focus.filter((r) => r.pom_day >= p.start && r.pom_day <= p.end).reduce((n, r) => n + r.blocks, 0);
  const open = input.risks.filter(isOpenRisk);
  return {
    projects_active: { value: active.length, previous: null },
    projects_late: { value: active.filter((p) => p.late).length, previous: null, note: active.some((p) => !p.target_date) ? `${active.filter((p) => !p.target_date).length} sin fecha objetivo` : undefined },
    deliverables_overdue: { value: d.overdue.length, previous: null },
    deliverables_soon: { value: d.soon.length, previous: null },
    focus_blocks_week: { value: input.focus.length ? blocks(week) : null, previous: input.focus.length ? blocks(prevWeek) : null },
    risks_open: { value: open.length, previous: null },
    risks_high: { value: open.filter((r) => riskLevel(r) === "high").length, previous: null },
  };
}

export interface MarketingInput {
  pieces: Piece[];
  metrics: PieceMetric[];
  channelGoals: Record<string, number>;
  unmeasuredDays: number;
}

export function computeMarketingMetrics(input: MarketingInput, today: IsoDate): Record<string, MetricValue> {
  const week = weekPeriod(today);
  const prevWeek = { start: addDays(week.start, -7), end: addDays(week.start, -1) };
  const latest = latestMetrics(input.metrics);
  const month = monthBounds(monthOf(today));
  const published = (p: { start: IsoDate; end: IsoDate }) => input.pieces.filter((x) => isPublishedIn(x, p.start, p.end)).length;
  const avg = avgInteractions(input.pieces, latest, month.start, month.end);
  return {
    pieces_published_week: { value: published(week), previous: published(prevWeek) },
    plan_compliance_week: { value: planCompliance(weeklyByChannel(input.pieces, input.channelGoals, today)), previous: null },
    pieces_late: { value: input.pieces.filter((p) => isLatePiece(p, today)).length, previous: null },
    interactions_per_piece: { value: avg == null ? null : Math.round(avg), previous: null },
    pieces_unmeasured: { value: input.pieces.filter((p) => isUnmeasured(p, latest, today, input.unmeasuredDays)).length, previous: null },
  };
}
