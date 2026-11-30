import Link from "next/link";
import { connection } from "next/server";
import { Clock, Plus } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getDashData } from "@/lib/db/okr";
import { buildDashView } from "@/lib/okr/dash";
import { getCommercialData } from "@/lib/db/leads";
import { getPinnedMetrics } from "@/lib/db/metrics";
import { attentionItems, leadName, weekPeriod } from "@/lib/commercial";
import { computeCommercialMetrics, computeFinanceMetrics, computeMarketingMetrics, computeOpsMetrics, metricByKey } from "@/lib/metrics";
import { getFocus, getWorkData } from "@/lib/db/ops";
import { activeProjects, opsAttention } from "@/lib/ops";
import { latestMetrics, marketingAttention } from "@/lib/marketing";
import { getFinanceData } from "@/lib/db/finance";
import { capStatus, financeAttention } from "@/lib/finance";
import { VERTICAL_LABEL } from "@/lib/okr/forms";
import { formatNumber, formatShortDate } from "@/lib/format";
import { isoWeekNumber, quarterLabel, quarterOf, todayCordoba, weekStart } from "@/lib/time";
import { PageHeader, EmptyState } from "./_components/page-header";
import { QuarterNav, resolveQuarter } from "./_components/quarter-nav";
import { StatusLight } from "./_components/status-light";
import { ProgressBar } from "./_components/progress-bar";
import { KrUpdateForm, WeeklyNoteForm } from "./_components/dash-forms";
import { MetricCards } from "./_components/metric-cards";
import { AttentionList, type AttentionEntry } from "./_components/attention-list";

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="font-display mb-3 text-2xl font-bold tracking-wide">{title}</h2>
      {children}
    </section>
  );
}

export default async function DashPage({ searchParams }: PageProps<"/">) {
  await connection(); // "hoy" se calcula en cada pedido
  const today = todayCordoba();
  const current = quarterOf(today);
  const quarter = resolveQuarter((await searchParams).q, current);
  const week = weekStart(today);
  const session = await getSession();
  const email = session.status === "ok" ? session.user.email : "";
  const [data, commercial, pinned, work, focus] = await Promise.all([getDashData(quarter, week), getCommercialData(today), getPinnedMetrics(), getWorkData(), getFocus(email, today)]);
  const isAdmin = session.status === "ok" && session.user.role === "admin";
  const metrics = computeCommercialMetrics(
    { ...commercial, stages: commercial.catalogs.stages, reference: commercial.settings.reference, rateUsdArs: commercial.settings.rateUsdArs },
    today,
  );
  // Finanzas solo la ve un admin (funcional 14.7).
  const finance = isAdmin ? await getFinanceData(today) : null;
  const financeMetrics = finance
    ? computeFinanceMetrics(
        { accounts: finance.accounts, transactions: finance.transactions, rateUsdArs: finance.commercial.rateUsdArs, cap: finance.settings.cap, capThresholds: finance.settings.capThresholds },
        today,
      )
    : {};
  const opsMetrics = computeOpsMetrics({ projects: work.projects, milestones: work.milestones, risks: work.risks, focus: focus.rows, deliverableWindow: work.settings.deliverableWindow }, today);
  const marketingMetrics = computeMarketingMetrics({ pieces: work.pieces, metrics: work.pieceMetrics, channelGoals: work.settings.channelGoals, unmeasuredDays: work.settings.unmeasuredDays }, today);
  const allMetrics = { ...metrics, ...financeMetrics, ...opsMetrics, ...marketingMetrics };
  // KR automáticos: toman el valor actual de su métrica (los montos van en unidades).
  const keyResults = data.keyResults.map((k) => {
    if (k.type !== "auto" || !k.metric_key) return k;
    const def = metricByKey(k.metric_key);
    const v = allMetrics[k.metric_key]?.value ?? null;
    return { ...k, current_value: v == null ? null : def?.format === "money" ? v / 100 : v, last_updated_at: new Date().toISOString() };
  });
  const view = buildDashView(quarter, today, data.objectives, keyResults, data.settings);
  const projectsInProgress = activeProjects(work.projects, work.milestones, today);
  // "Necesitan atención": lo del Q y lo que aporta cada vertical.
  const attention: AttentionEntry[] = [
    ...view.attention.map((a) => ({ ...a, key: `${a.kind}-${a.id}` })),
    ...attentionItems(commercial.leads, today, commercial.settings.stalledDays).map((a) => ({
      ...a,
      key: `${a.kind}-${a.leadId}`,
      href: `/comercial?lead=${a.leadId}`,
    })),
    ...(finance
      ? financeAttention(finance.transactions, today, capStatus(finance.transactions, today, finance.settings.cap, finance.settings.capThresholds), finance.settings.capMonthsWarning).map((a) => ({
          ...a,
          key: `${a.kind}-${a.id}`,
          href: a.kind.startsWith("cap") ? "/finanzas" : `/finanzas?tab=cobros&mov=${a.id}`,
        }))
      : []),
    ...opsAttention(work.projects, work.milestones, work.risks, today).map((a) => ({
      ...a,
      key: `${a.kind}-${a.id}`,
      href: a.kind.startsWith("risk") ? "/operaciones?tab=riesgos" : a.kind === "deliverable_overdue" ? "/operaciones" : `/operaciones?tab=proyectos&proyecto=${a.id}`,
    })),
    ...marketingAttention(work.pieces, latestMetrics(work.pieceMetrics), today, work.settings.unmeasuredDays).map((a) => ({
      ...a,
      key: `${a.kind}-${a.id}`,
      href: `/marketing?tab=piezas&pieza=${a.id}`,
    })),
  ];
  // "Esta semana": hitos de proyectos en curso que vencen de hoy al domingo.
  const weekMilestones = work.milestones
    .filter((m) => m.progress < 1 && m.target_date != null && m.target_date >= today && m.target_date <= weekPeriod(today).end && projectsInProgress.some((p) => p.id === m.project_id))
    .sort((a, b) => a.target_date!.localeCompare(b.target_date!));
  // "Esta semana": seguimientos de leads activos de hoy al domingo.
  const weekEnd = weekPeriod(today).end;
  const thisWeek = commercial.leads
    .filter((l) => l.status === "active" && l.next_action_date != null && l.next_action_date >= today && l.next_action_date <= weekEnd)
    .sort((a, b) => a.next_action_date!.localeCompare(b.next_action_date!));
  const configHref = quarter === current ? "/config" : `/config?q=${quarter}`;

  return (
    <>
      <PageHeader title="Dash general">
        <QuarterNav quarter={quarter} current={current} path="/" />
        <span>Semana {isoWeekNumber(today)}</span>
        {view.isCurrent && <span>· Ritmo esperado {Math.round(view.pace)}%</span>}
      </PageHeader>

      <div className="mb-6">
        <MetricCards pinned={pinned} values={allMetrics} today={today} thresholds={data.settings.thresholds} isAdmin={isAdmin} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="objetivos" className="flex flex-col gap-4">
          <h2 id="objetivos" className="font-display text-2xl font-bold tracking-wide">
            Objetivos del {quarterLabel(quarter)}
          </h2>
          {view.objectives.length === 0 ? (
            <EmptyState title={`Todavía no hay objetivos para el ${quarterLabel(quarter)}`}>
              <p className="text-muted">Cargá los objetivos del Q y sus Key Results para ver el avance contra el ritmo esperado.</p>
              {isAdmin && (
                <Link href={configHref} className="press leaf inline-flex items-center gap-2 bg-primary px-4 py-2 font-semibold text-primary-fg">
                  <Plus aria-hidden className="size-4" />
                  Cargar el primer objetivo
                </Link>
              )}
            </EmptyState>
          ) : (
            view.objectives.map((o, i) => (
              <article key={o.id} className="card animate-fade-up stagger p-5" style={{ "--i": i } as React.CSSProperties}>
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold tracking-wide text-accent-strong uppercase">{VERTICAL_LABEL[o.vertical]}</p>
                    <h3 className="text-lg font-bold">{o.title}</h3>
                  </div>
                  <StatusLight light={o.light} />
                </header>
                <div className="mt-3">
                  <ProgressBar value={o.progress} pace={view.isCurrent ? view.pace : undefined} light={o.light} label={`Avance de ${o.title}`} />
                </div>
                <details className="group mt-3" open={o.keyResults.length <= 3}>
                  <summary className="cursor-pointer text-sm font-semibold text-accent-strong">
                    {o.keyResults.length === 0 ? "Sin Key Results" : `${o.keyResults.length} Key Result${o.keyResults.length === 1 ? "" : "s"}`}
                  </summary>
                  <ul className="mt-2 flex flex-col divide-y divide-line">
                    {o.keyResults.map((k) => (
                      <li key={k.id} className="py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold">{k.title}</p>
                          <StatusLight light={k.light} label={k.type === "yesno" && k.is_done ? "Cumplido" : undefined} />
                        </div>
                        <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
                          {k.type === "yesno" ? (
                            <p className="text-sm text-muted">
                              {k.is_done ? "Cumplido" : `Fecha objetivo: ${k.target_date ? formatShortDate(k.target_date) : "fin del Q"}`}
                            </p>
                          ) : (
                            <ProgressBar value={k.progress} light={k.light} label={`Avance de ${k.title}`} />
                          )}
                          <p className="text-xs text-muted">
                            {k.type !== "yesno" && (
                              <span className="mr-2 font-semibold text-foreground">
                                {formatNumber(k.current_value, k.unit)} / {formatNumber(k.target_value, k.unit)}
                              </span>
                            )}
                            <span className={k.stale ? "font-semibold text-warn" : ""}>
                              {k.stale && <Clock aria-hidden className="mr-1 inline size-3" />}
                              Actualizado: {k.last_updated_at ? formatShortDate(k.last_updated_at) : "nunca"}
                            </span>
                          </p>
                        </div>
                        {k.type !== "auto" && (
                          <details className="mt-1">
                            <summary className="cursor-pointer text-xs font-semibold text-accent-strong">Actualizar</summary>
                            <KrUpdateForm id={k.id} type={k.type} current={k.current_value} isDone={k.is_done} unit={k.unit} />
                          </details>
                        )}
                      </li>
                    ))}
                  </ul>
                </details>
              </article>
            ))
          )}
          <section aria-labelledby="proyectos" className="card p-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="proyectos" className="font-display text-2xl font-bold tracking-wide">Proyectos en curso</h2>
              <Link href="/operaciones?tab=proyectos" className="text-sm font-semibold text-accent-strong hover:underline">Ver todos</Link>
            </div>
            {projectsInProgress.length === 0 ? (
              <p className="text-sm text-muted">{work.sync?.last_sync_at ? "No hay proyectos en curso en Linear." : "Todavía no se sincronizó con Linear."}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {projectsInProgress.slice(0, 8).map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <div>
                      <Link href={`/operaciones?tab=proyectos&proyecto=${p.id}`} className="font-semibold hover:underline">{p.name}</Link>
                      <p className="text-xs text-muted">
                        {p.vertical ? VERTICAL_LABEL[p.vertical as keyof typeof VERTICAL_LABEL] : "Sin clasificar"} · {p.kind === "client" ? "Cliente" : p.kind === "internal" ? "Interno" : "Sin tipo"} · {Math.round(p.progress * 100)}% hecho
                        {p.next ? ` · Próximo: ${p.next.name}` : ""}
                      </p>
                    </div>
                    {p.late ? <StatusLight light="red" label="Atrasado" /> : <span className="text-xs text-muted">{p.target_date ? `Vence ${formatShortDate(p.target_date)}` : "Sin fecha"}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </section>

        <aside className="flex flex-col gap-6">
          <Panel title="Necesitan atención">
            <AttentionList items={attention} />
          </Panel>
          <Panel title="Esta semana">
            {weekMilestones.length > 0 && (
              <ul className="mb-3 flex flex-col gap-2">
                {weekMilestones.map((m) => (
                  <li key={m.id} className="text-sm">
                    <span className="mr-2 inline-block w-14 font-semibold">{m.target_date === today ? "Hoy" : formatShortDate(m.target_date)}</span>
                    <span className="font-semibold">{m.name}</span>
                    <span className="block pl-16 text-xs text-muted">Hito · {work.projects.find((p) => p.id === m.project_id)?.name}</span>
                  </li>
                ))}
              </ul>
            )}
            {thisWeek.length === 0 ? (
              <p className="text-sm text-muted">{weekMilestones.length ? "Sin seguimientos de leads para lo que queda de la semana." : "No hay hitos ni seguimientos para lo que queda de la semana."}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {thisWeek.map((l) => (
                  <li key={l.id} className="text-sm">
                    <span className="mr-2 inline-block w-14 font-semibold">{l.next_action_date === today ? "Hoy" : formatShortDate(l.next_action_date)}</span>
                    <Link href={`/comercial?lead=${l.id}`} className="font-semibold hover:underline">
                      {leadName(l)}
                    </Link>
                    {l.next_action_text && <span className="block pl-16 text-xs text-muted">{l.next_action_text}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Notas de la semana">
            <WeeklyNoteForm weekStart={week} body={data.note?.body ?? ""} />
          </Panel>
        </aside>
      </div>
    </>
  );
}
