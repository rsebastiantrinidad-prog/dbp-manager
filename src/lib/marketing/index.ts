/** Reglas de Marketing (funcional 16.5). Puras. */
import { daysBetween, todayCordoba, weekStart, addDays, type IsoDate } from "@/lib/time";
import { trafficLight, type Light, type Thresholds } from "@/lib/okr";
import { formatShortDate } from "@/lib/format";

export const DEFAULT_UNMEASURED_DAYS = 7;

export interface Piece {
  id: string;
  identifier: string | null;
  title: string;
  url: string | null;
  channel: string | null;
  format: string | null;
  pillar: string | null;
  state_type: string;
  planned_date: IsoDate | null;
  published_at: string | null;
}

export interface PieceMetric {
  piece_id: string;
  measured_on: IsoDate;
  impressions: number | null;
  reactions: number | null;
  comments: number | null;
  shares: number | null;
}

export type PieceStatus = "idea" | "planned" | "production" | "published" | "canceled";
export const PIECE_STATUS_LABEL: Record<PieceStatus, string> = {
  idea: "Idea",
  planned: "Planificada",
  production: "En producción",
  published: "Publicada",
  canceled: "Cancelada",
};

/** Backlog = Idea, unstarted = Planificada, started = En producción, completed = Publicada. */
export function pieceStatus(p: Pick<Piece, "state_type">): PieceStatus {
  switch (p.state_type) {
    case "completed":
      return "published";
    case "started":
      return "production";
    case "unstarted":
      return "planned";
    case "canceled":
      return "canceled";
    default:
      return "idea";
  }
}

/** Día de publicación en Córdoba. */
export const publishedDay = (p: Piece): IsoDate | null => (p.published_at ? todayCordoba(new Date(p.published_at)) : null);

export const isPublishedIn = (p: Piece, start: IsoDate, end: IsoDate) => {
  const d = publishedDay(p);
  return pieceStatus(p) === "published" && d != null && d >= start && d <= end;
};

/** Atrasada: fecha planificada anterior a hoy y sin publicar (ni cancelada). */
export const isLatePiece = (p: Piece, today: IsoDate) => p.planned_date != null && p.planned_date < today && !["published", "canceled"].includes(pieceStatus(p));

/** Última medición de cada pieza. */
export function latestMetrics(metrics: PieceMetric[]): Map<string, PieceMetric> {
  const out = new Map<string, PieceMetric>();
  for (const m of metrics) {
    const prev = out.get(m.piece_id);
    if (!prev || m.measured_on >= prev.measured_on) out.set(m.piece_id, m);
  }
  return out;
}

export const interactions = (m: PieceMetric) => (m.reactions ?? 0) + (m.comments ?? 0) + (m.shares ?? 0);

/** Publicada hace más de N días y sin métricas. */
export function isUnmeasured(p: Piece, latest: Map<string, PieceMetric>, today: IsoDate, days = DEFAULT_UNMEASURED_DAYS): boolean {
  const d = publishedDay(p);
  return pieceStatus(p) === "published" && d != null && daysBetween(d, today) > days && !latest.has(p.id);
}

/** Promedio de interacciones de las piezas medidas publicadas en el período. */
export function avgInteractions(pieces: Piece[], latest: Map<string, PieceMetric>, start: IsoDate, end: IsoDate): number | null {
  const measured = pieces.filter((p) => isPublishedIn(p, start, end) && latest.has(p.id));
  if (!measured.length) return null;
  return measured.reduce((s, p) => s + interactions(latest.get(p.id)!), 0) / measured.length;
}

export interface ChannelWeek {
  channel: string;
  published: number;
  goal: number;
  progress: number | null;
  light: Light;
}

/** Piezas publicadas en la semana por canal contra la meta, con el semáforo de ritmo. */
export function weeklyByChannel(pieces: Piece[], goals: Record<string, number>, today: IsoDate, thresholds?: Thresholds): ChannelWeek[] {
  const start = weekStart(today);
  const end = addDays(start, 6);
  const expected = ((daysBetween(start, today) + 1) / 7) * 100;
  const channels = [...new Set([...Object.keys(goals), ...pieces.map((p) => p.channel).filter((c): c is string => !!c)])];
  return channels.map((channel) => {
    const published = pieces.filter((p) => p.channel === channel && isPublishedIn(p, start, end)).length;
    const goal = goals[channel] ?? 0;
    const progress = goal > 0 ? Math.min(100, (published / goal) * 100) : null;
    return { channel, published, goal, progress, light: progress == null ? "neutral" : trafficLight(progress, expected, thresholds) };
  });
}

/** Cumplimiento del plan: publicadas / meta del período (total), en %. */
export function planCompliance(rows: ChannelWeek[]): number | null {
  const goal = rows.reduce((s, r) => s + r.goal, 0);
  if (!goal) return null;
  return (rows.reduce((s, r) => s + Math.min(r.published, r.goal || r.published), 0) / goal) * 100;
}

/** Origen de leads que corresponde a cada canal. */
export const CHANNEL_ORIGIN: Record<string, string> = { LinkedIn: "linkedin", Instagram: "instagram", Web: "web" };

export type MarketingAttentionKind = "piece_late" | "piece_unmeasured";

export function marketingAttention(pieces: Piece[], latest: Map<string, PieceMetric>, today: IsoDate, unmeasuredDays = DEFAULT_UNMEASURED_DAYS) {
  const items: { kind: MarketingAttentionKind; id: string; title: string; detail: string; url: string | null }[] = [];
  for (const p of pieces) {
    if (isLatePiece(p, today)) items.push({ kind: "piece_late", id: p.id, title: p.title, detail: `Pieza atrasada: planificada para el ${formatShortDate(p.planned_date)}${p.channel ? ` · ${p.channel}` : ""}`, url: p.url });
    else if (isUnmeasured(p, latest, today, unmeasuredDays)) items.push({ kind: "piece_unmeasured", id: p.id, title: p.title, detail: "Publicada y sin métricas cargadas", url: p.url });
  }
  return items;
}
