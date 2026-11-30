import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { CircleX, ExternalLink, Plus } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getFocus, getWorkData } from "@/lib/db/ops";
import { getPinnedMetrics } from "@/lib/db/metrics";
import { activeProjects, deliverables, isOpenRisk, isRiskToReview, opsAttention, riskLevel, RISK_LABEL, weeklyFocus, type Risk } from "@/lib/ops";
import { computeOpsMetrics, metricByKey } from "@/lib/metrics";
import { VERTICAL_LABEL, type Vertical } from "@/lib/okr/forms";
import { formatShortDate } from "@/lib/format";
import { todayCordoba } from "@/lib/time";
import { PageHeader } from "../_components/page-header";
import { MetricCards } from "../_components/metric-cards";
import { ProgressBar } from "../_components/progress-bar";
import { StatusLight } from "../_components/status-light";
import { AttentionList } from "../_components/attention-list";
import { hrefWith, type Params } from "../comercial/_components/url";
import { SidePanel } from "../finanzas/_components/panel";
import { RiskForm, RiskStatusForm } from "./_components/forms";
import { SyncStatus } from "./_components/sync-status";

export const metadata: Metadata = { title: "Operaciones" };

const TABS = [
  { key: "resumen", label: "Resumen" },
  { key: "proyectos", label: "Proyectos" },
  { key: "riesgos", label: "Riesgos" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const MODULE_DEFAULT = ["projects_active", "projects_late", "deliverables_overdue", "focus_blocks_week", "risks_open", "risks_high"];
const KIND_LABEL = { client: "Cliente", internal: "Interno" } as const;
const RISK_STATUS = { open: "Abierto", mitigated: "Mitigado", closed: "Cerrado" } as const;
const verticalLabel = (v: string | null) => (v ? VERTICAL_LABEL[v as Vertical] ?? v : "Sin clasificar");

function Card({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      <h2 className="font-display mb-3 text-2xl font-bold tracking-wide">{title}</h2>
      {children}
    </section>
  );
}

const LEVEL_CLASS = { low: "bg-ok-soft text-ok", medium: "bg-warn-bg text-warn", high: "bg-bad-soft text-bad" } as const;
function RiskBadge({ r }: { r: Pick<Risk, "probability" | "impact"> }) {
  const level = riskLevel(r);
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${LEVEL_CLASS[level]}`}>{RISK_LABEL[level]} · {r.probability * r.impact}</span>;
}

export default async function OperacionesPage({ searchParams }: PageProps<"/operaciones">) {
  await connection();
  const params = (await searchParams) as Params;
  const tab: Tab = TABS.some((t) => t.key === params.tab) ? (params.tab as Tab) : "resumen";
  const today = todayCordoba();
  const session = await getSession();
  const email = session.status === "ok" ? session.user.email : "";
  const [work, pinned, focus] = await Promise.all([getWorkData(), getPinnedMetrics(), getFocus(email, today)]);
  const projectName = (id: string | null) => work.projects.find((p) => p.id === id)?.name ?? null;
  const closeHref = hrefWith(params, { proyecto: undefined, riesgo: undefined, nuevo: undefined }, "/operaciones");

  return (
    <>
      <PageHeader title="Operaciones" />
      <nav aria-label="Solapas de Operaciones" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <Link key={t.key} href={t.key === "resumen" ? "/operaciones" : `/operaciones?tab=${t.key}`} aria-current={tab === t.key ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold whitespace-nowrap ${tab === t.key ? "border-primary text-foreground" : "border-transparent text-muted hover:text-foreground"}`}>
            {t.label}
          </Link>
        ))}
      </nav>
      <SyncStatus sync={work.sync} hasKey={work.hasLinearKey} />

      {tab === "resumen" && <Resumen work={work} pinned={pinned} focus={focus} today={today} projectName={projectName} />}
      {tab === "proyectos" && <Proyectos work={work} params={params} today={today} />}
      {tab === "riesgos" && <Riesgos work={work} params={params} projectName={projectName} />}

      {typeof params.proyecto === "string" && <ProjectPanel id={params.proyecto} work={work} today={today} closeHref={closeHref} />}
      {params.nuevo === "riesgo" && (
        <SidePanel title="Nuevo riesgo" closeHref={closeHref}>
          <RiskForm projects={work.projects.filter((p) => p.status_type === "started")} />
        </SidePanel>
      )}
    </>
  );
}

function Resumen({ work, pinned, focus, today, projectName }: { work: Awaited<ReturnType<typeof getWorkData>>; pinned: Awaited<ReturnType<typeof getPinnedMetrics>>; focus: Awaited<ReturnType<typeof getFocus>>; today: string; projectName: (id: string | null) => string | null }) {
  const metrics = computeOpsMetrics({ projects: work.projects, milestones: work.milestones, risks: work.risks, focus: focus.rows, deliverableWindow: work.settings.deliverableWindow }, today);
  const modulePinned = pinned.filter((p) => metricByKey(p.metric_key)?.vertical === "operaciones");
  const cards = modulePinned.length ? modulePinned : MODULE_DEFAULT.map((metric_key, sort) => ({ metric_key, sort, target_value: null }));
  const d = deliverables(work.projects, work.milestones, today, work.settings.deliverableWindow);
  // Sectores: los focos de PoM con lo configurado en Config (vertical y meta).
  const sectors = focus.focos.map((f) => {
    const saved = work.sectors.find((x) => x.foco_id === f.id);
    return { foco_id: f.id, name: f.name, vertical: saved?.vertical ?? null, weekly_goal: saved?.weekly_goal ?? null };
  });
  const sectorFocus = weeklyFocus(sectors, focus.rows, today, work.settings.okr.thresholds);
  const attention = opsAttention(work.projects, work.milestones, work.risks, today).map((a) => ({
    ...a,
    key: `${a.kind}-${a.id}`,
    href: a.kind.startsWith("risk") ? `/operaciones?tab=riesgos` : a.kind === "deliverable_overdue" ? undefined : `/operaciones?tab=proyectos&proyecto=${a.id}`,
  }));
  const Deliverable = ({ m, late }: { m: (typeof d.overdue)[number]; late: boolean }) => (
    <li className={`rounded-xl px-3 py-2 text-sm ${late ? "bg-bad-soft" : "bg-tint"}`}>
      <p className="font-semibold">{m.name}</p>
      <p className={`text-xs ${late ? "font-semibold text-bad" : "text-muted"}`}>
        {late && <CircleX aria-hidden className="mr-1 inline size-3" />}
        {late ? "Vencido" : "Vence"} el {formatShortDate(m.target_date)} · {projectName(m.project_id)}
      </p>
    </li>
  );
  return (
    <div className="flex flex-col gap-6">
      <MetricCards pinned={cards} values={metrics} today={today} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <Card title="Entregables">
            {d.overdue.length + d.soon.length === 0 ? (
              <p className="text-sm text-muted">No hay entregables vencidos ni para los próximos {work.settings.deliverableWindow} días. Los entregables son los hitos con fecha de los proyectos en curso.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {d.overdue.map((m) => <Deliverable key={m.id} m={m} late />)}
                {d.soon.map((m) => <Deliverable key={m.id} m={m} late={false} />)}
              </ul>
            )}
          </Card>
          <Card title="Foco por sector (semana)">
            {!focus.available ? (
              <p className="text-sm text-muted">Los bloques de foco se leen de PoM. En este entorno no hay datos de PoM disponibles.</p>
            ) : sectorFocus.length === 0 ? (
              <p className="text-sm text-muted">No hay focos en PoM para tu cuenta.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {sectorFocus.map((s) => (
                  <li key={s.foco_id}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                      <span className="font-semibold">{s.name} <span className="text-xs font-normal text-muted">· {verticalLabel(s.vertical)}</span></span>
                      <span>{s.blocks}{s.weekly_goal ? ` / ${s.weekly_goal}` : ""} bloques</span>
                    </div>
                    {s.weekly_goal ? <ProgressBar value={s.progress} light={s.light} label={`Foco de ${s.name}`} /> : null}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-muted">La vertical y la meta de cada sector se configuran en <Link href="/config#operaciones" className="underline">Config</Link>.</p>
          </Card>
        </div>
        <Card title="Necesitan atención">
          <AttentionList items={attention} />
        </Card>
      </div>
    </div>
  );
}

function Proyectos({ work, params, today }: { work: Awaited<ReturnType<typeof getWorkData>>; params: Params; today: string }) {
  const kind = typeof params.tipo === "string" ? params.tipo : "";
  const vertical = typeof params.vertical === "string" ? params.vertical : "";
  const list = activeProjects(work.projects, work.milestones, today).filter((p) => (!kind || p.kind === kind) && (!vertical || (vertical === "none" ? !p.vertical : p.vertical === vertical)));
  const select = "rounded-xl border border-line bg-surface px-3 py-2 text-sm";
  return (
    <div className="flex flex-col gap-4">
      <form method="get" action="/operaciones" className="card flex flex-wrap items-end gap-3 p-4">
        <input type="hidden" name="tab" value="proyectos" />
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
          Tipo
          <select name="tipo" defaultValue={kind} className={select}>
            <option value="">Todos</option>
            <option value="client">Cliente</option>
            <option value="internal">Interno</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
          Vertical
          <select name="vertical" defaultValue={vertical} className={select}>
            <option value="">Todas</option>
            {Object.entries(VERTICAL_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            <option value="none">Sin clasificar</option>
          </select>
        </label>
        <button type="submit" className="press leaf bg-primary px-4 py-2 text-sm font-semibold text-primary-fg">Filtrar</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[48rem] text-sm">
          <caption className="sr-only">Proyectos en curso</caption>
          <thead className="border-b border-line text-left text-xs text-muted">
            <tr>
              <th className="px-4 py-2 font-semibold">Proyecto</th>
              <th className="px-4 py-2 font-semibold">Tipo</th>
              <th className="px-4 py-2 font-semibold">Vertical</th>
              <th className="px-4 py-2 font-semibold">Avance</th>
              <th className="px-4 py-2 font-semibold">Próximo hito</th>
              <th className="px-4 py-2 font-semibold">Fecha límite</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {list.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">No hay proyectos en curso{kind || vertical ? " con esos filtros" : ""}.</td></tr>}
            {list.map((p) => (
              <tr key={p.id} className="hover:bg-tint">
                <td className="px-4 py-2">
                  <Link href={hrefWith(params, { proyecto: p.id }, "/operaciones")} className="font-semibold hover:underline">{p.name}</Link>
                </td>
                <td className="px-4 py-2">{p.kind ? KIND_LABEL[p.kind] : "—"}</td>
                <td className="px-4 py-2">{verticalLabel(p.vertical)}</td>
                <td className="px-4 py-2">{Math.round(p.progress * 100)}%</td>
                <td className="px-4 py-2">{p.next ? `${p.next.name}${p.next.target_date ? ` · ${formatShortDate(p.next.target_date)}` : ""}` : "—"}</td>
                <td className={`px-4 py-2 ${p.late ? "font-semibold text-bad" : ""}`}>
                  {p.late && <CircleX aria-hidden className="mr-1 inline size-3.5" />}
                  {p.target_date ? formatShortDate(p.target_date) : <span className="text-muted">Sin fecha</span>}
                  {p.late && <span className="sr-only"> (atrasado)</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">Proyectos en estado In Progress en Linear. Sin fecha objetivo no se puede marcar el atraso.</p>
    </div>
  );
}

function ProjectPanel({ id, work, today, closeHref }: { id: string; work: Awaited<ReturnType<typeof getWorkData>>; today: string; closeHref: string }) {
  const p = work.projects.find((x) => x.id === id);
  if (!p) return <SidePanel title="Proyecto no encontrado" closeHref={closeHref}><p className="text-sm text-muted">No está en la copia de Linear.</p></SidePanel>;
  const ms = work.milestones.filter((m) => m.project_id === id).sort((a, b) => a.sort - b.sort);
  const risks = work.risks.filter((r) => r.project_id === id && r.status !== "closed");
  const late = p.target_date != null && p.target_date < today && p.status_type === "started";
  return (
    <SidePanel title={p.name} closeHref={closeHref}>
      <p className="mb-4 flex flex-wrap gap-2 text-sm">
        <span className="rounded-full bg-surface-2 px-3 py-1 font-semibold">{verticalLabel(p.vertical)}</span>
        {p.kind && <span className="rounded-full bg-surface-2 px-3 py-1 font-semibold">{KIND_LABEL[p.kind]}</span>}
        {late && <StatusLight light="red" label="Atrasado" />}
      </p>
      <div className="mb-4"><ProgressBar value={p.progress * 100} light={late ? "red" : "neutral"} label="Avance de tareas" /></div>
      <p className="mb-4 text-sm">Fecha límite: {p.target_date ? formatShortDate(p.target_date) : "sin fecha"}{p.status_name ? ` · ${p.status_name}` : ""}</p>
      {p.url && (
        <a href={p.url} target="_blank" rel="noreferrer noopener" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-accent-strong underline">
          Abrir en Linear <ExternalLink aria-hidden className="size-3.5" />
        </a>
      )}
      <h3 className="mt-2 mb-2 font-semibold">Hitos</h3>
      {ms.length === 0 ? <p className="text-sm text-muted">Sin hitos.</p> : (
        <ul className="mb-4 flex flex-col gap-2 text-sm">
          {ms.map((m) => {
            const overdue = m.progress < 1 && m.target_date != null && m.target_date < today;
            return (
              <li key={m.id} className="flex items-center justify-between gap-2 rounded-xl bg-tint px-3 py-2">
                <span>{m.name}</span>
                <span className={`text-xs ${overdue ? "font-semibold text-bad" : "text-muted"}`}>
                  {m.progress >= 1 ? "Completo" : `${Math.round(m.progress * 100)}%`}{m.target_date ? ` · ${formatShortDate(m.target_date)}` : ""}{overdue ? " · vencido" : ""}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <h3 className="mb-2 font-semibold">Riesgos</h3>
      {risks.length === 0 ? <p className="text-sm text-muted">Sin riesgos abiertos.</p> : (
        <ul className="flex flex-col gap-2 text-sm">{risks.map((r) => <li key={r.id} className="flex items-center justify-between gap-2"><span>{r.title}</span><RiskBadge r={r} /></li>)}</ul>
      )}
    </SidePanel>
  );
}

function Riesgos({ work, params, projectName }: { work: Awaited<ReturnType<typeof getWorkData>>; params: Params; projectName: (id: string | null) => string | null }) {
  const open = work.risks.filter((r) => r.status !== "closed");
  const closed = work.risks.filter((r) => r.status === "closed");
  const today = todayCordoba();
  const cell = (prob: number, imp: number) => work.risks.filter((r) => isOpenRisk(r) && r.probability === prob && r.impact === imp).length;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-end">
        <Link href={hrefWith(params, { nuevo: "riesgo" }, "/operaciones")} className="press leaf inline-flex items-center gap-2 bg-primary px-4 py-2 font-semibold text-primary-fg">
          <Plus aria-hidden className="size-4" /> Nuevo riesgo
        </Link>
      </div>
      <Card title="Matriz de riesgos abiertos">
        <table className="text-sm">
          <caption className="sr-only">Cantidad de riesgos abiertos por probabilidad e impacto</caption>
          <thead>
            <tr><th className="p-2 text-left text-xs text-muted">Probabilidad \ Impacto</th>{[1, 2, 3].map((i) => <th key={i} scope="col" className="p-2 text-xs text-muted">{i}</th>)}</tr>
          </thead>
          <tbody>
            {[3, 2, 1].map((prob) => (
              <tr key={prob}>
                <th scope="row" className="p-2 text-left text-xs text-muted">{prob}</th>
                {[1, 2, 3].map((imp) => {
                  const n = cell(prob, imp);
                  const level = riskLevel({ probability: prob, impact: imp });
                  return <td key={imp} className={`size-16 rounded-lg text-center font-display text-2xl font-bold ${n ? LEVEL_CLASS[level] : "bg-surface-2 text-muted"}`} aria-label={`${n} riesgo${n === 1 ? "" : "s"}, nivel ${RISK_LABEL[level].toLowerCase()}`}>{n}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card title={`Riesgos (${open.length})`}>
        {open.length === 0 ? <p className="text-sm text-muted">No hay riesgos abiertos ni mitigados.</p> : (
          <ul className="flex flex-col divide-y divide-line">
            {open.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{r.title}</p>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold">{RISK_STATUS[r.status]}</span>
                    <RiskBadge r={r} />
                  </div>
                </div>
                <p className="text-xs text-muted">
                  {[projectName(r.project_id), r.owner && `Responsable: ${r.owner}`, r.review_date && `Revisar el ${formatShortDate(r.review_date)}${isRiskToReview(r, today) ? " (vencida)" : ""}`, r.mitigation && `Mitigación: ${r.mitigation}`].filter(Boolean).join(" · ")}
                </p>
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-accent-strong">Editar o cambiar estado</summary>
                  <div className="mt-3 flex flex-col gap-4">
                    <RiskStatusForm id={r.id} status={r.status} />
                    <RiskForm projects={work.projects.filter((p) => p.status_type === "started")} defaults={r} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {closed.length > 0 && (
        <details className="card p-5">
          <summary className="cursor-pointer font-semibold">Cerrados ({closed.length})</summary>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {closed.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2"><span className="text-muted line-through">{r.title}</span><RiskStatusForm id={r.id} status="closed" /></li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
