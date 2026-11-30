/**
 * Reglas de Operaciones y del bloque "Proyectos en curso" del Dash
 * (funcional 12.3 y 15.5). Puras.
 */
import { addDays, daysBetween, weekStart, type IsoDate } from "@/lib/time";
import { trafficLight, type Light, type Thresholds } from "@/lib/okr";
import { formatShortDate } from "@/lib/format";

export const DEFAULT_DELIVERABLE_WINDOW = 14;

export interface Project {
  id: string;
  name: string;
  url: string | null;
  vertical: string | null;
  kind: "client" | "internal" | null;
  status_type: string;
  status_name: string | null;
  target_date: IsoDate | null;
  progress: number;
}

export interface Milestone {
  id: string;
  project_id: string;
  name: string;
  target_date: IsoDate | null;
  progress: number;
  sort: number;
}

export interface Risk {
  id: string;
  title: string;
  description: string | null;
  project_id: string | null;
  probability: number;
  impact: number;
  status: "open" | "mitigated" | "closed";
  owner: string | null;
  mitigation: string | null;
  review_date: IsoDate | null;
}

/** Proyecto activo: en curso (Linear "started"). */
export const isActive = (p: Project) => p.status_type === "started";
export const isClassified = (p: Project) => p.vertical != null && p.kind != null;

/** Atrasado: pasó su fecha límite y no está completado. */
export const isLate = (p: Project, today: IsoDate) => p.target_date != null && p.target_date < today && p.status_type !== "completed" && p.status_type !== "canceled";

export const isMilestoneDone = (m: Milestone) => m.progress >= 1;

/** Próximo hito: el primero sin completar, en el orden del proyecto. */
export function nextMilestone(projectId: string, milestones: Milestone[]): Milestone | null {
  return milestones.filter((m) => m.project_id === projectId && !isMilestoneDone(m)).sort((a, b) => a.sort - b.sort)[0] ?? null;
}

export const isDeliverableOverdue = (m: Milestone, today: IsoDate) => !isMilestoneDone(m) && m.target_date != null && m.target_date < today;
export const isDeliverableSoon = (m: Milestone, today: IsoDate, window = DEFAULT_DELIVERABLE_WINDOW) =>
  !isMilestoneDone(m) && m.target_date != null && m.target_date >= today && m.target_date <= addDays(today, window);

export interface ProjectView extends Project {
  late: boolean;
  next: Milestone | null;
}

/** Proyectos en curso: los atrasados primero, después por fecha límite. */
export function activeProjects(projects: Project[], milestones: Milestone[], today: IsoDate): ProjectView[] {
  return projects
    .filter(isActive)
    .map((p) => ({ ...p, late: isLate(p, today), next: nextMilestone(p.id, milestones) }))
    .sort((a, b) => Number(b.late) - Number(a.late) || (a.target_date ?? "9999").localeCompare(b.target_date ?? "9999") || a.name.localeCompare(b.name, "es"));
}

/** Entregables (hitos de proyectos activos) vencidos y próximos. */
export function deliverables(projects: Project[], milestones: Milestone[], today: IsoDate, window = DEFAULT_DELIVERABLE_WINDOW) {
  const active = new Set(projects.filter(isActive).map((p) => p.id));
  const mine = milestones.filter((m) => active.has(m.project_id));
  const byDate = (a: Milestone, b: Milestone) => (a.target_date ?? "").localeCompare(b.target_date ?? "");
  return {
    overdue: mine.filter((m) => isDeliverableOverdue(m, today)).sort(byDate),
    soon: mine.filter((m) => isDeliverableSoon(m, today, window)).sort(byDate),
  };
}

// --- Riesgos ---------------------------------------------------------------

export type RiskLevel = "low" | "medium" | "high";
export const RISK_LABEL: Record<RiskLevel, string> = { low: "Bajo", medium: "Medio", high: "Alto" };

/** Probabilidad × impacto: 1 a 2 bajo, 3 a 4 medio, 6 a 9 alto. */
export function riskLevel(r: Pick<Risk, "probability" | "impact">): RiskLevel {
  const score = r.probability * r.impact;
  return score >= 6 ? "high" : score >= 3 ? "medium" : "low";
}

export const isOpenRisk = (r: Risk) => r.status === "open";
export const isRiskToReview = (r: Risk, today: IsoDate) => isOpenRisk(r) && r.review_date != null && r.review_date < today;

// --- Foco (PoM) ------------------------------------------------------------

export interface FocusRow {
  foco_id: string;
  pom_day: IsoDate;
  blocks: number;
}

export interface Sector {
  foco_id: string;
  name: string;
  vertical: string | null;
  weekly_goal: number | null;
}

export interface SectorFocus extends Sector {
  blocks: number;
  progress: number | null;
  light: Light;
}

/** Bloques de la semana por sector contra su meta, con el semáforo de ritmo. */
export function weeklyFocus(sectors: Sector[], rows: FocusRow[], today: IsoDate, thresholds?: Thresholds): SectorFocus[] {
  const start = weekStart(today);
  const expected = ((daysBetween(start, today) + 1) / 7) * 100;
  return sectors.map((s) => {
    const blocks = rows.filter((r) => r.foco_id === s.foco_id && r.pom_day >= start && r.pom_day <= today).reduce((n, r) => n + r.blocks, 0);
    const progress = s.weekly_goal ? Math.min(100, (blocks / s.weekly_goal) * 100) : null;
    return { ...s, blocks, progress, light: progress == null ? "neutral" : trafficLight(progress, expected, thresholds) };
  });
}

// --- Necesitan atención ------------------------------------------------------

export type OpsAttentionKind = "project_late" | "project_unclassified" | "deliverable_overdue" | "risk_high" | "risk_review";

export interface OpsAttentionItem {
  kind: OpsAttentionKind;
  id: string;
  title: string;
  detail: string;
  url?: string | null;
}

export function opsAttention(projects: Project[], milestones: Milestone[], risks: Risk[], today: IsoDate): OpsAttentionItem[] {
  const items: OpsAttentionItem[] = [];
  const projectName = (id: string) => projects.find((p) => p.id === id)?.name ?? "Proyecto";
  for (const p of projects.filter(isActive)) {
    if (isLate(p, today)) {
      const d = daysBetween(p.target_date!, today);
      items.push({ kind: "project_late", id: p.id, title: p.name, detail: `Atrasado hace ${d} día${d === 1 ? "" : "s"}`, url: p.url });
    }
    if (!isClassified(p)) items.push({ kind: "project_unclassified", id: p.id, title: p.name, detail: "Sin clasificar: le falta la etiqueta de vertical o de tipo en Linear", url: p.url });
  }
  for (const m of deliverables(projects, milestones, today).overdue) {
    items.push({ kind: "deliverable_overdue", id: m.id, title: m.name, detail: `Entregable vencido el ${formatShortDate(m.target_date)} · ${projectName(m.project_id)}` });
  }
  for (const r of risks.filter(isOpenRisk)) {
    if (riskLevel(r) === "high") items.push({ kind: "risk_high", id: r.id, title: r.title, detail: `Riesgo alto (${r.probability * r.impact})` });
    else if (isRiskToReview(r, today)) items.push({ kind: "risk_review", id: r.id, title: r.title, detail: `Riesgo para revisar desde el ${formatShortDate(r.review_date)}` });
  }
  return items;
}
