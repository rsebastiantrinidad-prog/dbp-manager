/**
 * Reglas del módulo Comercial (funcional 13.6). Funciones puras: reciben filas
 * y "hoy" en Córdoba, devuelven valores. Ninguna lee la base.
 */
import { addDays, daysBetween, todayCordoba, weekStart, type IsoDate } from "@/lib/time";
import { toReference, type Currency } from "@/lib/money";
import { trafficLight, type Light, type Thresholds } from "@/lib/okr";

export const LEAD_STATUSES = ["active", "paused", "won", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const STATUS_LABEL: Record<LeadStatus, string> = {
  active: "Activo",
  paused: "Pausado",
  won: "Ganado",
  lost: "Perdido",
};

export const INTERACTION_TYPES = ["meeting", "call", "whatsapp", "email", "proposal", "other"] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];

export const INTERACTION_LABEL: Record<InteractionType, string> = {
  meeting: "Reunión",
  call: "Llamada",
  whatsapp: "WhatsApp",
  email: "Mail",
  proposal: "Propuesta enviada",
  other: "Otro",
};

export const PRIORITY_LABEL = { high: "Alta", medium: "Media", low: "Baja" } as const;
export type Priority = keyof typeof PRIORITY_LABEL;

export const DEFAULT_STALLED_DAYS = 14;
export const DEFAULT_WEEKLY_GOAL = 10;

export interface Stage {
  key: string;
  label: string;
  sort: number;
  probability: number | null;
  is_terminal: number | boolean;
}

export interface CatalogOption {
  key: string;
  label: string;
}

/** Lo mínimo de un lead que usan las reglas. */
export interface LeadSummary {
  id: string;
  company: string | null;
  contact_name: string | null;
  stage_key: string;
  status: LeadStatus;
  origin_key: string;
  industry_key: string | null;
  value_amount: number | null;
  value_currency: Currency | null;
  probability: number | null;
  next_action_date: IsoDate | null;
  next_action_text: string | null;
  paused_until: IsoDate | null;
  last_interaction_at: string | null;
  created_at: string;
  priority: Priority | null;
}

export interface InteractionRow {
  lead_id: string;
  at: string;
  type: InteractionType;
}

export interface StageHistoryRow {
  lead_id: string;
  from_stage: string | null;
  to_stage: string;
  at: string;
}

export interface Period {
  start: IsoDate;
  end: IsoDate;
}

/** Día de Córdoba de un instante guardado en UTC. */
export const dayOf = (iso: string): IsoDate => todayCordoba(new Date(iso));

export const inPeriod = (date: IsoDate, p: Period) => date >= p.start && date <= p.end;

export function weekPeriod(today: IsoDate): Period {
  const start = weekStart(today);
  return { start, end: addDays(start, 6) };
}

export function leadName(lead: Pick<LeadSummary, "company" | "contact_name">): string {
  if (lead.company && lead.contact_name) return `${lead.company} · ${lead.contact_name}`;
  return lead.company || lead.contact_name || "(sin nombre)";
}

// ---------------------------------------------------------------------------
// Estados de un lead
// ---------------------------------------------------------------------------

/** Lead trabajado: tuvo al menos una interacción en el período. */
export function workedLeadIds(interactions: InteractionRow[], period: Period): Set<string> {
  return new Set(interactions.filter((i) => inPeriod(dayOf(i.at), period)).map((i) => i.lead_id));
}

/** Seguimiento vencido: lead activo con próxima acción anterior a hoy. */
export function isFollowUpOverdue(lead: Pick<LeadSummary, "status" | "next_action_date">, today: IsoDate): boolean {
  return lead.status === "active" && lead.next_action_date != null && lead.next_action_date < today;
}

/**
 * Lead frenado: activo y sin interacción hace más de N días. Si nunca tuvo
 * interacciones, cuenta desde el alta (un lead recién cargado no está frenado).
 */
export function isStalled(
  lead: Pick<LeadSummary, "status" | "last_interaction_at" | "created_at">,
  today: IsoDate,
  days = DEFAULT_STALLED_DAYS,
): boolean {
  if (lead.status !== "active") return false;
  const since = dayOf(lead.last_interaction_at ?? lead.created_at);
  return daysBetween(since, today) > days;
}

/** Pausado con la fecha para retomar cumplida. */
export function isDueToResume(lead: Pick<LeadSummary, "status" | "paused_until">, today: IsoDate): boolean {
  return lead.status === "paused" && lead.paused_until != null && lead.paused_until <= today;
}

/** Probabilidad del lead: la propia si la tiene, si no la de su etapa. */
export function leadProbability(lead: Pick<LeadSummary, "probability" | "stage_key">, stages: Stage[]): number {
  if (lead.probability != null) return lead.probability;
  return stages.find((s) => s.key === lead.stage_key)?.probability ?? 0;
}

// ---------------------------------------------------------------------------
// Pipeline y embudo
// ---------------------------------------------------------------------------

export interface Pipeline {
  /** En centavos de la moneda de referencia. */
  cents: number;
  currency: Currency;
  /** Leads que no se pudieron convertir por falta de cotización. */
  missingRate: number;
  leads: number;
}

/**
 * Pipeline ponderado: suma de valor × probabilidad de los leads activos con
 * valor, convertida a la moneda de referencia.
 */
export function weightedPipeline(leads: LeadSummary[], stages: Stage[], reference: Currency, rateUsdArs: number | null): Pipeline {
  let cents = 0;
  let missingRate = 0;
  let count = 0;
  for (const lead of leads) {
    if (lead.status !== "active" || lead.value_amount == null || lead.value_currency == null) continue;
    const converted = toReference({ cents: lead.value_amount, currency: lead.value_currency }, reference, rateUsdArs);
    if (converted == null) {
      missingRate++;
      continue;
    }
    cents += Math.round((converted * leadProbability(lead, stages)) / 100);
    count++;
  }
  return { cents, currency: reference, missingRate, leads: count };
}

export interface FunnelRow {
  stage: Stage;
  count: number;
  /** Valor sin ponderar, en centavos de la moneda de referencia. */
  cents: number;
}

/** Embudo: leads activos por etapa no terminal, con cantidad y valor. */
export function funnel(leads: LeadSummary[], stages: Stage[], reference: Currency, rateUsdArs: number | null): FunnelRow[] {
  return sortStages(stages)
    .filter((s) => !s.is_terminal)
    .map((stage) => {
      const inStage = leads.filter((l) => l.status === "active" && l.stage_key === stage.key);
      const cents = inStage.reduce((sum, l) => {
        if (l.value_amount == null || l.value_currency == null) return sum;
        return sum + (toReference({ cents: l.value_amount, currency: l.value_currency }, reference, rateUsdArs) ?? 0);
      }, 0);
      return { stage, count: inStage.length, cents };
    });
}

export const sortStages = (stages: Stage[]) => [...stages].sort((a, b) => a.sort - b.sort);

/**
 * Conversión entre etapas: de los leads que llegaron a `from` en el período,
 * cuántos llegaron después a una etapa más avanzada (sin contar Perdido).
 */
export function stageConversion(
  history: StageHistoryRow[],
  stages: Stage[],
  fromKey: string,
  period: Period,
): { reached: number; converted: number; rate: number | null } {
  const order = new Map(stages.map((s) => [s.key, s]));
  const from = order.get(fromKey);
  if (!from) return { reached: 0, converted: 0, rate: null };
  const arrivals = new Map<string, string>();
  for (const h of history) {
    if (h.to_stage !== fromKey || !inPeriod(dayOf(h.at), period)) continue;
    const prev = arrivals.get(h.lead_id);
    if (!prev || h.at < prev) arrivals.set(h.lead_id, h.at);
  }
  let converted = 0;
  for (const [leadId, at] of arrivals) {
    const advanced = history.some((h) => {
      const to = order.get(h.to_stage);
      return h.lead_id === leadId && h.at >= at && to != null && to.sort > from.sort && !(to.is_terminal && (to.probability ?? 0) === 0);
    });
    if (advanced) converted++;
  }
  const reached = arrivals.size;
  return { reached, converted, rate: reached ? (converted / reached) * 100 : null };
}

export interface SourceRow {
  key: string;
  label: string;
  leads: number;
  won: number;
  /** Ganados / leads del origen, en %. */
  conversion: number | null;
}

/** Leads y conversión por origen (los creados en el período, si se indica). */
export function leadsBySource(leads: LeadSummary[], origins: CatalogOption[], period?: Period): SourceRow[] {
  const scoped = period ? leads.filter((l) => inPeriod(dayOf(l.created_at), period)) : leads;
  const rows = origins.map((o) => {
    const mine = scoped.filter((l) => l.origin_key === o.key);
    const won = mine.filter((l) => l.status === "won").length;
    return { key: o.key, label: o.label, leads: mine.length, won, conversion: mine.length ? (won / mine.length) * 100 : null };
  });
  return rows.filter((r) => r.leads > 0).sort((a, b) => b.leads - a.leads);
}

// ---------------------------------------------------------------------------
// Atención y planificación
// ---------------------------------------------------------------------------

export type CommercialAttentionKind = "followup_overdue" | "stalled" | "resume";

export interface CommercialAttentionItem {
  kind: CommercialAttentionKind;
  leadId: string;
  title: string;
  detail: string;
  /** Para ordenar: lo más viejo primero. */
  since: IsoDate;
}

export function attentionItems(leads: LeadSummary[], today: IsoDate, stalledDays = DEFAULT_STALLED_DAYS): CommercialAttentionItem[] {
  const items: CommercialAttentionItem[] = [];
  for (const lead of leads) {
    const title = leadName(lead);
    if (isFollowUpOverdue(lead, today)) {
      const late = daysBetween(lead.next_action_date!, today);
      items.push({
        kind: "followup_overdue",
        leadId: lead.id,
        title,
        detail: `Seguimiento vencido hace ${late} día${late === 1 ? "" : "s"}${lead.next_action_text ? ` · ${lead.next_action_text}` : ""}`,
        since: lead.next_action_date!,
      });
    } else if (isStalled(lead, today, stalledDays)) {
      const since = dayOf(lead.last_interaction_at ?? lead.created_at);
      items.push({
        kind: "stalled",
        leadId: lead.id,
        title,
        detail: `Frenado: sin interacción hace ${daysBetween(since, today)} días`,
        since,
      });
    }
    if (isDueToResume(lead, today)) {
      items.push({ kind: "resume", leadId: lead.id, title, detail: "Pausado: llegó la fecha para retomar", since: lead.paused_until! });
    }
  }
  const order: Record<CommercialAttentionKind, number> = { followup_overdue: 0, stalled: 1, resume: 2 };
  return items.sort((a, b) => order[a.kind] - order[b.kind] || a.since.localeCompare(b.since));
}

export interface PlanningDay {
  date: IsoDate;
  leads: LeadSummary[];
}

export interface Planning {
  overdue: LeadSummary[];
  days: PlanningDay[];
}

/** Próximas acciones de los leads activos en la semana, con los vencidos arriba. */
export function weekPlanning(leads: LeadSummary[], today: IsoDate): Planning {
  const week = weekPeriod(today);
  const active = leads.filter((l) => l.status === "active" && l.next_action_date);
  const byDate = (a: LeadSummary, b: LeadSummary) => a.next_action_date!.localeCompare(b.next_action_date!) || leadName(a).localeCompare(leadName(b), "es");
  const overdue = active.filter((l) => l.next_action_date! < today).sort(byDate);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(week.start, i);
    return { date, leads: date < today ? [] : active.filter((l) => l.next_action_date === date).sort(byDate) };
  });
  return { overdue, days };
}

export interface WeeklyGoal {
  worked: number;
  goal: number;
  /** Avance contra la meta, de 0 a 100. */
  progress: number;
  /** Días transcurridos de la semana / 7, de 0 a 100. */
  expected: number;
  light: Light;
}

/** Meta semanal de leads trabajados, con el mismo semáforo de ritmo que el Q. */
export function weeklyGoal(worked: number, goal: number, today: IsoDate, thresholds?: Thresholds): WeeklyGoal {
  const elapsed = daysBetween(weekStart(today), today) + 1;
  const expected = (elapsed / 7) * 100;
  const progress = goal > 0 ? Math.min(100, (worked / goal) * 100) : 100;
  return { worked, goal, progress, expected, light: goal > 0 ? trafficLight(progress, expected, thresholds) : "neutral" };
}

// ---------------------------------------------------------------------------
// Filtros de la tabla de leads
// ---------------------------------------------------------------------------

export interface LeadFilters {
  stage?: string[];
  industry?: string[];
  origin?: string[];
  status?: string[];
  q?: string;
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Filtros múltiples (cada grupo es un "o", los grupos se combinan con "y"). */
export function filterLeads(leads: LeadSummary[], f: LeadFilters): LeadSummary[] {
  const q = f.q ? norm(f.q.trim()) : "";
  return leads.filter(
    (l) =>
      (!f.stage?.length || f.stage.includes(l.stage_key)) &&
      (!f.industry?.length || (l.industry_key != null && f.industry.includes(l.industry_key))) &&
      (!f.origin?.length || f.origin.includes(l.origin_key)) &&
      (!f.status?.length || f.status.includes(l.status)) &&
      (!q || norm(leadName(l)).includes(q)),
  );
}

/** Orden de la tabla: próxima acción más cercana primero, sin fecha al final. */
export function sortLeads(leads: LeadSummary[]): LeadSummary[] {
  return [...leads].sort((a, b) => {
    if (a.next_action_date && b.next_action_date) return a.next_action_date.localeCompare(b.next_action_date);
    if (a.next_action_date) return -1;
    if (b.next_action_date) return 1;
    return b.created_at.localeCompare(a.created_at);
  });
}
