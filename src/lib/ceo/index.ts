/**
 * Centro de mando del Dash: lo que mira el CEO de una empresa unipersonal.
 * Indicadores adelantados (cobertura, embudo, foco) junto a los atrasados
 * (caja, cobrado). Funciones puras sobre filas ya leídas.
 */
import { addDays, daysBetween, weekStart, type IsoDate } from "@/lib/time";
import { addMonths, monthBounds, monthOf, txArs, type Account, type Recurring, type Tx } from "@/lib/finance";
import { dayOf, type Stage, type StageHistoryRow } from "@/lib/commercial";
import type { FocusRow, Milestone, Project } from "@/lib/ops";
import { isPublishedIn, type Piece } from "@/lib/marketing";

// ---------------------------------------------------------------------------
// Caja mes a mes (para la línea de tendencia del "aire")
// ---------------------------------------------------------------------------

export interface CashPoint {
  month: string;
  /** Caja al cierre del mes, en centavos de pesos (el mes actual: a hoy). */
  cents: number;
}

/** Saldo de todas las cuentas al cierre de cada uno de los últimos `n` meses. */
export function cashSeries(accounts: Account[], txs: Tx[], rateUsdArs: number | null, today: IsoDate, n = 6): CashPoint[] {
  const current = monthOf(today);
  return Array.from({ length: n }, (_, i) => {
    const month = addMonths(current, i - n + 1);
    const end = month === current ? today : monthBounds(month).end;
    let cents = 0;
    for (const a of accounts) {
      if (a.opening_date > end) continue;
      let balance = a.opening_balance;
      for (const t of txs) {
        if (t.voided_at || t.account_id !== a.id || t.status !== "settled" || !t.settled_date) continue;
        if (t.settled_date < a.opening_date || t.settled_date > end) continue;
        balance += t.kind === "income" ? t.amount : -t.amount;
      }
      cents += txArs(balance, a.currency, rateUsdArs) ?? 0;
    }
    return { month, cents };
  });
}

// ---------------------------------------------------------------------------
// Cobertura de los próximos 3 meses
// ---------------------------------------------------------------------------

export interface Coverage {
  /** Lo que hay que cubrir: gasto mensual promedio × meses. */
  target: number;
  /** Cobros pendientes (vencidos incluidos) esperados en el horizonte. */
  confirmed: number;
  /** Pipeline ponderado de Comercial: potencial, sin fecha. */
  weighted: number;
  /** (confirmado + ponderado) / objetivo, en %. */
  pct: number | null;
  months: number;
}

/**
 * ¿Lo que viene alcanza para cubrir los gastos de los próximos meses? Indicador
 * adelantado: se ve semanas antes de que falte la caja.
 */
export function coverage(txs: Tx[], avgSpend: number, weightedPipeline: number, today: IsoDate, months = 3): Coverage {
  const horizon = addDays(today, months * 30);
  const confirmed = txs
    .filter((t) => !t.voided_at && t.kind === "income" && t.status === "pending" && (t.expected_date == null || t.expected_date <= horizon))
    .reduce((s, t) => s + t.amount_ars, 0);
  const target = avgSpend * months;
  return { target, confirmed, weighted: weightedPipeline, pct: target > 0 ? ((confirmed + weightedPipeline) / target) * 100 : null, months };
}

// ---------------------------------------------------------------------------
// Embudo: tasa de cierre y conversión por etapa
// ---------------------------------------------------------------------------

export interface WinRate {
  won: number;
  lost: number;
  /** Ganados / decididos, en %. Null sin decisiones. */
  rate: number | null;
  days: number;
}

/** Tasa de cierre de los últimos `days` días (ventana larga: con pocas decisiones, un mes engaña). */
export function winRate(history: StageHistoryRow[], stages: Stage[], today: IsoDate, days = 90): WinRate {
  const from = addDays(today, -days);
  const terminal = new Map(stages.filter((s) => s.is_terminal).map((s) => [s.key, (s.probability ?? 0) > 0]));
  const decided = new Map<string, boolean>();
  for (const h of [...history].sort((a, b) => a.at.localeCompare(b.at))) {
    if (!terminal.has(h.to_stage) || dayOf(h.at) < from) continue;
    decided.set(h.lead_id, terminal.get(h.to_stage)!);
  }
  const won = [...decided.values()].filter(Boolean).length;
  const lost = decided.size - won;
  return { won, lost, rate: decided.size ? (won / decided.size) * 100 : null, days };
}

export interface FunnelStep {
  key: string;
  label: string;
  /** Leads que pasaron por la etapa en la ventana. */
  reached: number;
  /** De esos, los que siguieron a una etapa más avanzada (sin Perdido), en %. */
  conversion: number | null;
}

/** Flujo del embudo en la ventana: cuántos llegaron a cada etapa abierta y cuántos avanzaron. */
export function funnelFlow(history: StageHistoryRow[], stages: Stage[], today: IsoDate, days = 90): FunnelStep[] {
  const from = addDays(today, -days);
  const ordered = [...stages].sort((a, b) => a.sort - b.sort);
  const rank = new Map(ordered.map((s) => [s.key, s]));
  const recent = history.filter((h) => dayOf(h.at) >= from);
  return ordered
    .filter((s) => !s.is_terminal)
    .map((s) => {
      const leads = new Set(recent.filter((h) => h.to_stage === s.key).map((h) => h.lead_id));
      const advanced = [...leads].filter((id) =>
        recent.some((h) => {
          const to = rank.get(h.to_stage);
          return h.lead_id === id && to != null && to.sort > s.sort && !(to.is_terminal && (to.probability ?? 0) === 0);
        }),
      ).length;
      return { key: s.key, label: s.label, reached: leads.size, conversion: leads.size ? (advanced / leads.size) * 100 : null };
    });
}

// ---------------------------------------------------------------------------
// Semanas: foco (PoM) y publicaciones (Marketing)
// ---------------------------------------------------------------------------

export interface WeekPoint {
  week: IsoDate;
  value: number;
}

const lastWeeks = (today: IsoDate, n: number) => Array.from({ length: n }, (_, i) => addDays(weekStart(today), (i - n + 1) * 7));

/** Bloques de foco por semana (las últimas `n`, con la actual). */
export function focusWeeks(rows: FocusRow[], today: IsoDate, n = 8): WeekPoint[] {
  return lastWeeks(today, n).map((week) => ({
    week,
    value: rows.filter((r) => r.pom_day >= week && r.pom_day <= addDays(week, 6)).reduce((s, r) => s + r.blocks, 0),
  }));
}

/** Piezas publicadas por semana (las últimas `n`, con la actual). */
export function publishedWeeks(pieces: Piece[], today: IsoDate, n = 8): WeekPoint[] {
  return lastWeeks(today, n).map((week) => ({ week, value: pieces.filter((p) => isPublishedIn(p, week, addDays(week, 6))).length }));
}

// ---------------------------------------------------------------------------
// Línea de tiempo de entregas
// ---------------------------------------------------------------------------

export interface TimelineRow {
  id: string;
  name: string;
  target: IsoDate | null;
  late: boolean;
  progress: number;
  milestones: { id: string; name: string; date: IsoDate; done: boolean; late: boolean }[];
}

export interface Timeline {
  start: IsoDate;
  end: IsoDate;
  today: IsoDate;
  rows: TimelineRow[];
}

/** Proyectos en curso con sus hitos en una ventana de semanas (2 atrás, 10 adelante por defecto). */
export function timeline(projects: Project[], milestones: Milestone[], today: IsoDate, weeksBack = 2, weeksAhead = 10): Timeline {
  const start = addDays(weekStart(today), -weeksBack * 7);
  const end = addDays(weekStart(today), weeksAhead * 7 - 1);
  const rows = projects
    .filter((p) => p.status_type === "started")
    .map((p) => ({
      id: p.id,
      name: p.name,
      target: p.target_date,
      late: p.target_date != null && p.target_date < today,
      progress: p.progress,
      milestones: milestones
        .filter((m) => m.project_id === p.id && m.target_date)
        .map((m) => ({ id: m.id, name: m.name, date: m.target_date!, done: m.progress >= 1, late: m.progress < 1 && m.target_date! < today })),
    }))
    .sort((a, b) => Number(b.late) - Number(a.late) || (a.target ?? "9999").localeCompare(b.target ?? "9999"));
  return { start, end, today, rows };
}

/** Posición (0 a 1) de una fecha dentro de la ventana; fuera de la ventana, null. */
export function positionIn(date: IsoDate, start: IsoDate, end: IsoDate): number | null {
  if (date < start || date > end) return null;
  return daysBetween(start, date) / Math.max(1, daysBetween(start, end));
}

// ---------------------------------------------------------------------------
// Salud por vertical
// ---------------------------------------------------------------------------

export type Health = "good" | "watch" | "act";

/** Estado de una vertical según sus avisos: 0 bien, 1 o 2 mirar, 3 o más (o uno grave) actuar. */
export function verticalHealth(items: number, serious: number): Health {
  if (serious > 0 || items >= 3) return "act";
  return items > 0 ? "watch" : "good";
}

export { monthOf, addMonths, txArs, type Recurring };
