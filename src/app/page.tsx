import Link from "next/link";
import { connection } from "next/server";
import { Clock, Plus } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getDashData } from "@/lib/db/okr";
import { buildDashView } from "@/lib/okr/dash";
import { getCommercialData } from "@/lib/db/leads";
import { getPinnedMetrics } from "@/lib/db/metrics";
import { attentionItems, leadName, weekPeriod } from "@/lib/commercial";
import { computeCommercialMetrics, computeFinanceMetrics } from "@/lib/metrics";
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
  const [data, commercial, pinned, session] = await Promise.all([getDashData(quarter, week), getCommercialData(today), getPinnedMetrics(), getSession()]);
  const view = buildDashView(quarter, today, data.objectives, data.keyResults, data.settings);
  const isAdmin = session.status === "ok" && session.user.role === "admin";
  // Finanzas solo la ve un admin (funcional 14.7).
  const finance = isAdmin ? await getFinanceData(today) : null;
  const financeMetrics = finance
    ? computeFinanceMetrics(
        { accounts: finance.accounts, transactions: finance.transactions, rateUsdArs: finance.commercial.rateUsdArs, cap: finance.settings.cap, capThresholds: finance.settings.capThresholds },
        today,
      )
    : {};
  const metrics = computeCommercialMetrics(
    { ...commercial, stages: commercial.catalogs.stages, reference: commercial.settings.reference, rateUsdArs: commercial.settings.rateUsdArs },
    today,
  );
  // "Necesitan atención": lo del Q y lo que aporta cada vertical (en el MVP-1, Comercial).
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
  ];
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
        <MetricCards pinned={pinned} values={{ ...metrics, ...financeMetrics }} today={today} thresholds={data.settings.thresholds} isAdmin={isAdmin} />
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
          <p className="text-xs text-muted">Los proyectos en curso se suman con la lectura de Linear (MVP-3).</p>
        </section>

        <aside className="flex flex-col gap-6">
          <Panel title="Necesitan atención">
            <AttentionList items={attention} />
          </Panel>
          <Panel title="Esta semana">
            {thisWeek.length === 0 ? (
              <p className="text-sm text-muted">No hay seguimientos para lo que queda de la semana.</p>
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
