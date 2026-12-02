import Link from "next/link";
import { connection } from "next/server";
import { CalendarDays, CircleAlert, Clock, NotebookPen, Plus } from "lucide-react";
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
import { EmptyState } from "./_components/page-header";
import { QuarterNav, resolveQuarter } from "./_components/quarter-nav";
import { StatusLight } from "./_components/status-light";
import { ProgressBar } from "./_components/progress-bar";
import { KrUpdateForm, WeeklyNoteForm } from "./_components/dash-forms";
import { MetricCards } from "./_components/metric-cards";
import { AttentionList, type AttentionEntry } from "./_components/attention-list";
import { DashHero } from "./_components/dash-hero";
import { AirCard, CashFlowCard, CoverageCard, FocusCard, FunnelCard, PulseStrip, TimelineCard, VisibilityCard, moneyShort, type VerticalPulse } from "./_components/command-center";
import { MiniBars, MiniMeter, Sparkline } from "./_components/charts";
import { ZoomTile } from "./_components/zoom";
import { Collapsible } from "./_components/collapsible";
import { AccordionItem } from "./_components/accordion";
import { cashSeries, coverage, focusWeeks, funnelFlow, publishedWeeks, timeline, verticalHealth, winRate } from "@/lib/ceo";
import { accountBalances, avgMonthlySpend, monthLabel, monthlySeries, projection, runway, totalCash } from "@/lib/finance";
import { leadsBySource, weightedPipeline } from "@/lib/commercial";
import { addDays } from "@/lib/time";

export default async function DashPage({ searchParams }: PageProps<"/">) {
  await connection(); // "hoy" se calcula en cada pedido
  const today = todayCordoba();
  const current = quarterOf(today);
  const quarter = resolveQuarter((await searchParams).q, current);
  const week = weekStart(today);
  const session = await getSession();
  const email = session.status === "ok" ? session.user.email : "";
  const [data, commercial, pinned, work, focus] = await Promise.all([getDashData(quarter, week), getCommercialData(today), getPinnedMetrics(), getWorkData(), getFocus(email, today, 8)]);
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

  // --- Centro de mando ------------------------------------------------------
  const kindsOf = (...k: string[]) => attention.filter((a) => k.includes(a.kind));
  const pulse = (key: string, label: string, href: string, kinds: string[], serious: string[], headline: string): VerticalPulse => {
    const items = kindsOf(...kinds);
    return { key, label, href, items: items.length, health: verticalHealth(items.length, items.filter((a) => serious.includes(a.kind)).length), headline };
  };
  const redKrs = view.objectives.flatMap((o) => o.keyResults).filter((k) => k.light === "red").length;
  const pipelineArs = weightedPipeline(commercial.leads, commercial.catalogs.stages, "ARS", commercial.settings.rateUsdArs).cents;
  const win = winRate(commercial.history, commercial.catalogs.stages, today);
  const pulses: VerticalPulse[] = [
    pulse("okr", "Objetivos", "#objetivos", ["kr_red", "kr_stale"], ["kr_red"], view.objectives.length ? `${view.objectives.length} objetivos · ${redKrs} KR atrasados` : "Sin objetivos cargados para el Q"),
    pulse("comercial", "Comercial", "/comercial", ["followup_overdue", "stalled", "resume"], ["followup_overdue"], `${commercial.leads.filter((l) => l.status === "active").length} leads activos · cierre ${win.rate == null ? "—" : `${Math.round(win.rate)}%`}`),
    pulse("marketing", "Marketing", "/marketing", ["piece_late", "piece_unmeasured"], ["piece_late"], `${allMetrics.pieces_published_week?.value ?? 0} piezas publicadas esta semana`),
    pulse("operaciones", "Operaciones", "/operaciones", ["project_late", "project_unclassified", "deliverable_overdue", "risk_high", "risk_review"], ["project_late", "deliverable_overdue", "risk_high"], `${projectsInProgress.length} proyectos en curso · ${projectsInProgress.filter((p) => p.late).length} atrasados`),
    ...(finance
      ? [pulse("finanzas", "Finanzas", "/finanzas", ["collection_overdue", "payment_overdue", "cap_near", "cap_months"], ["collection_overdue", "cap_months"], `Runway ${allMetrics.runway?.value == null ? "—" : `${(allMetrics.runway.value as number).toLocaleString("es-AR", { maximumFractionDigits: 1 })} meses`}`)]
      : []),
  ];
  const fin = finance
    ? (() => {
        const rate = finance.commercial.rateUsdArs;
        const spend = avgMonthlySpend(finance.transactions, today);
        const cash = totalCash(accountBalances(finance.accounts, finance.transactions), rate);
        const past = monthlySeries(finance.transactions, today, 6).map((m) => ({ ...m, projected: false }));
        const ahead = projection(finance.transactions, finance.recurrings, today, rate, 3)
          .slice(1)
          .map((m) => ({ month: m.month, collected: m.income, expenses: m.expense, projected: true }));
        return {
          runway: runway(cash.cents, spend),
          cash,
          series: cashSeries(finance.accounts, finance.transactions, rate, today, 6),
          flow: [...past, ...ahead],
          coverage: coverage(finance.transactions, spend, pipelineArs, today),
        };
      })()
    : null;
  const focusByWeek = focusWeeks(focus.rows, today);
  const pubWeeks = publishedWeeks(work.pieces, today);
  const funnelSteps = funnelFlow(commercial.history, commercial.catalogs.stages, today);
  const tl = timeline(work.projects, work.milestones, today);
  const lateCount = tl.rows.filter((r) => r.late).length;
  const soonEnd = addDays(today, 14);
  const milestonesSoon = tl.rows.flatMap((r) => r.milestones).filter((m) => !m.done && m.date >= today && m.date <= soonEnd).length;
  const milestonesByWeek = Array.from({ length: 8 }, (_, i) => {
    const from = addDays(week, i * 7);
    return tl.rows.flatMap((r) => r.milestones).filter((m) => !m.done && m.date >= from && m.date <= addDays(from, 6)).length;
  });
  const sectorsThisWeek = focus.focos
    .map((f) => ({ label: f.name, value: focus.rows.filter((r) => r.foco_id === f.id && r.pom_day >= week).reduce((n, r) => n + r.blocks, 0) }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);
  const focusGoal = work.sectors.reduce((s, x) => s + (x.weekly_goal ?? 0), 0) || null;
  const publishGoal = Object.values(work.settings.channelGoals).reduce((s, v) => s + v, 0);
  const lastFlow = fin?.flow.filter((m) => !m.projected).slice(-2, -1)[0] ?? null;
  const origins90 = leadsBySource(commercial.leads, commercial.catalogs.origins, { start: addDays(today, -90), end: today }).map((r) => ({ label: r.label, value: r.leads, hint: `${r.won} ganados` }));

  return (
    <>
      <DashHero
        name={session.status === "ok" ? session.user.name : null}
        week={isoWeekNumber(today)}
        quarterLabel={quarterLabel(current)}
        pace={quarter === current ? Math.round(view.pace) : null}
        attention={attention.length}
        followUps={thisWeek.length}
        lateProjects={projectsInProgress.filter((p) => p.late).length}
      />

      <PulseStrip pulses={pulses} />

      <Collapsible id="indicadores" title="Indicadores clave" summary="tocá una tarjeta para ampliarla">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {fin && (
            <>
              <ZoomTile
                title="Aire"
                question="¿Cuánto me dura la caja?"
                kpi={<>{fin.runway == null ? "—" : fin.runway.toLocaleString("es-AR", { maximumFractionDigits: 1 })}<span className="ml-1 text-lg font-semibold text-muted">meses</span></>}
                caption={`${moneyShort(fin.cash.cents)} en caja hoy`}
                mini={<Sparkline values={fin.series.map((x) => x.cents)} labels={fin.series.map((x) => monthLabel(x.month))} format={moneyShort} caption="Caja de los últimos 6 meses" />}
                tone={fin.runway == null ? "neutral" : fin.runway < 3 ? "act" : fin.runway < 6 ? "watch" : "good"}
                href="/finanzas"
                hrefLabel="Ir a Finanzas"
              >
                <AirCard runway={fin.runway} cash={fin.cash.cents} series={fin.series} missingRate={fin.cash.missingRate} />
              </ZoomTile>
              <ZoomTile
                title="Flujo de caja"
                question="¿Entra más de lo que sale?"
                kpi={moneyShort(lastFlow ? lastFlow.collected - lastFlow.expenses : 0)}
                caption={lastFlow ? `neto de ${monthLabel(lastFlow.month)}` : "sin movimientos"}
                mini={<MiniBars values={fin.flow.filter((m) => !m.projected).map((m) => m.collected - m.expenses)} />}
                tone={lastFlow && lastFlow.collected - lastFlow.expenses < 0 ? "watch" : "neutral"}
                href="/finanzas?tab=movimientos"
                hrefLabel="Ver movimientos"
              >
                <CashFlowCard months={fin.flow} />
              </ZoomTile>
              <ZoomTile
                title="Cobertura"
                question="¿Alcanza lo que viene para 3 meses?"
                kpi={fin.coverage.pct == null ? "—" : `${Math.round(fin.coverage.pct)}%`}
                caption={fin.coverage.pct == null ? "sin gastos para medir" : fin.coverage.pct >= 100 ? "cubierto" : `faltan ${moneyShort(fin.coverage.target - fin.coverage.confirmed - fin.coverage.weighted)}`}
                mini={<MiniMeter value={fin.coverage.confirmed + fin.coverage.weighted} max={fin.coverage.target} />}
                tone={fin.coverage.pct == null ? "neutral" : fin.coverage.pct >= 100 ? "good" : fin.coverage.pct >= 60 ? "watch" : "act"}
                href="/finanzas?tab=cobros"
                hrefLabel="Ver cobros"
              >
                <CoverageCard c={fin.coverage} />
              </ZoomTile>
            </>
          )}
          <ZoomTile
            title="Embudo"
            question="¿El comercial empuja?"
            kpi={moneyShort(pipelineArs)}
            caption={`pipeline ponderado · cierre ${win.rate == null ? "—" : `${Math.round(win.rate)}%`} a 90 días`}
            mini={<MiniBars values={funnelSteps.map((x) => x.reached)} />}
            href="/comercial"
            hrefLabel="Ir a Comercial"
          >
            <FunnelCard steps={funnelSteps} win={win} pipeline={pipelineArs} />
          </ZoomTile>
          <ZoomTile
            title="Entregas"
            question="¿Qué entrego y cuándo?"
            kpi={<>{milestonesSoon}<span className="ml-1 text-lg font-semibold text-muted">hitos</span></>}
            caption={`en las próximas 2 semanas · ${lateCount} proyecto${lateCount === 1 ? "" : "s"} atrasado${lateCount === 1 ? "" : "s"}`}
            mini={<MiniBars values={milestonesByWeek} color="2" />}
            tone={lateCount ? "act" : "neutral"}
            href="/operaciones?tab=proyectos"
            hrefLabel="Ir a Operaciones"
          >
            <TimelineCard t={tl} />
          </ZoomTile>
          <ZoomTile
            title="Foco"
            question="¿Dónde pongo mi tiempo?"
            kpi={<>{focusByWeek[focusByWeek.length - 1]?.value ?? 0}<span className="ml-1 text-lg font-semibold text-muted">bloques</span></>}
            caption={focus.available ? `esta semana${focusGoal ? ` de ${focusGoal}` : ""} · la anterior ${focusByWeek[focusByWeek.length - 2]?.value ?? 0}` : "PoM no disponible en este entorno"}
            mini={<MiniBars values={focusByWeek.map((w) => w.value)} />}
            href="/operaciones"
            hrefLabel="Ir a Operaciones"
          >
            <FocusCard weeks={focusByWeek} sectors={sectorsThisWeek} goal={focusGoal} available={focus.available} />
          </ZoomTile>
          <ZoomTile
            title="Visibilidad"
            question="¿Me ven? ¿Trae leads?"
            kpi={<>{pubWeeks[pubWeeks.length - 1]?.value ?? 0}<span className="ml-1 text-lg font-semibold text-muted">piezas</span></>}
            caption={`esta semana${publishGoal ? ` de ${publishGoal}` : ""} · ${origins90.reduce((n, o) => n + o.value, 0)} leads en 90 días`}
            mini={<MiniBars values={pubWeeks.map((w) => w.value)} color="2" />}
            href="/marketing"
            hrefLabel="Ir a Marketing"
          >
            <VisibilityCard weeks={pubWeeks} goal={publishGoal} origins={origins90} />
          </ZoomTile>
        </div>
      </Collapsible>

      <Collapsible id="metricas" title="Métricas ancladas" summary={`${pinned.length} tarjetas`} defaultOpen={false}>
        <MetricCards pinned={pinned} values={allMetrics} today={today} thresholds={data.settings.thresholds} isAdmin={isAdmin} />
      </Collapsible>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div id="objetivos" className="min-w-0 scroll-mt-6">
        <Collapsible
          id="objetivos"
          title={`Objetivos del ${quarterLabel(quarter)}`}
          summary={`${view.objectives.length} objetivos`}
          actions={
            <div className="text-sm text-muted">
              <QuarterNav quarter={quarter} current={current} path="/" />
            </div>
          }
        >
        <div className="flex flex-col gap-4">
          {view.objectives.length === 0 ? (
            <EmptyState title={`Todavía no hay objetivos para el ${quarterLabel(quarter)}`} driver="arranque">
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
                <details className="group mt-3">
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
        </div>
        </Collapsible>
        </div>

        <aside className="flex flex-col xl:pt-[3.25rem]">
          <div className="card sticky top-6 divide-y divide-line overflow-hidden p-0">
            <AccordionItem id="atencion" icon={<CircleAlert aria-hidden className="size-4" />} title="Necesitan atención" count={attention.length} tone={attention.length ? "act" : "neutral"}>
              <AttentionList items={attention} />
            </AccordionItem>
            <AccordionItem id="semana" icon={<CalendarDays aria-hidden className="size-4" />} title="Esta semana" count={weekMilestones.length + thisWeek.length}>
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
            </AccordionItem>
            <AccordionItem id="notas" icon={<NotebookPen aria-hidden className="size-4" />} title="Notas de la semana" count={data.note?.body ? "con notas" : undefined} defaultOpen={false}>
              <WeeklyNoteForm weekStart={week} body={data.note?.body ?? ""} />
            </AccordionItem>
          </div>
        </aside>
      </div>
    </>
  );
}
