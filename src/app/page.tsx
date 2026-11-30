import Link from "next/link";
import { connection } from "next/server";
import { CircleX, Clock, Plus } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getDashData } from "@/lib/db/okr";
import { buildDashView, type AttentionItem } from "@/lib/okr/dash";
import { VERTICAL_LABEL } from "@/lib/okr/forms";
import { formatNumber, formatShortDate } from "@/lib/format";
import { isoWeekNumber, quarterLabel, quarterOf, todayCordoba, weekStart } from "@/lib/time";
import { PageHeader, EmptyState } from "./_components/page-header";
import { QuarterNav, resolveQuarter } from "./_components/quarter-nav";
import { StatusLight } from "./_components/status-light";
import { ProgressBar } from "./_components/progress-bar";
import { KrUpdateForm, WeeklyNoteForm } from "./_components/dash-forms";

const ATTENTION_ICON: Record<AttentionItem["kind"], typeof CircleX> = { kr_red: CircleX, kr_stale: Clock };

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
  const [data, session] = await Promise.all([getDashData(quarter, week), getSession()]);
  const view = buildDashView(quarter, today, data.objectives, data.keyResults, data.settings);
  const isAdmin = session.status === "ok" && session.user.role === "admin";
  const configHref = quarter === current ? "/config" : `/config?q=${quarter}`;

  return (
    <>
      <PageHeader title="Dash general">
        <QuarterNav quarter={quarter} current={current} path="/" />
        <span>Semana {isoWeekNumber(today)}</span>
        {view.isCurrent && <span>· Ritmo esperado {Math.round(view.pace)}%</span>}
      </PageHeader>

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
          <p className="text-xs text-muted">
            Las tarjetas de métricas y los proyectos en curso se suman con Comercial (paso 6) y con la lectura de Linear (MVP-3).
          </p>
        </section>

        <aside className="flex flex-col gap-6">
          <Panel title="Necesitan atención">
            {view.attention.length === 0 ? (
              <p className="text-sm text-muted">Nada pendiente por ahora.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {view.attention.map((a) => {
                  const Icon = ATTENTION_ICON[a.kind];
                  return (
                    <li key={`${a.kind}-${a.id}`} className="flex gap-2">
                      <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${a.kind === "kr_red" ? "text-bad" : "text-warn"}`} />
                      <div>
                        <p className="text-sm font-semibold">{a.title}</p>
                        <p className="text-xs text-muted">{a.detail}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
          <Panel title="Esta semana">
            <p className="text-sm text-muted">Los seguimientos de leads que vencen esta semana aparecen acá cuando esté Comercial.</p>
          </Panel>
          <Panel title="Notas de la semana">
            <WeeklyNoteForm weekStart={week} body={data.note?.body ?? ""} />
          </Panel>
        </aside>
      </div>
    </>
  );
}
