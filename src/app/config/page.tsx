import type { Metadata } from "next";
import { Pencil, Plus } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getQuarterForConfig } from "@/lib/db/okr";
import { KR_TYPE_LABEL, VERTICAL_LABEL } from "@/lib/okr/forms";
import { formatNumber, formatShortDate } from "@/lib/format";
import { quarterLabel, quarterOf, todayCordoba } from "@/lib/time";
import { toggleKeyResultAction, toggleObjectiveAction } from "@/app/actions/okr";
import { PageHeader, EmptyState } from "../_components/page-header";
import { QuarterNav, resolveQuarter } from "../_components/quarter-nav";
import { KeyResultForm, ObjectiveForm } from "./okr-forms";
import { PinnedMetricsForm, SettingsForm } from "./settings-forms";
import { getDb } from "@/lib/db";
import { commercialSettings, okrSettings, settingsStatement, toSettingsMap } from "@/lib/db/settings";
import { getPinnedMetrics } from "@/lib/db/metrics";
import { MAX_PINNED, METRICS } from "@/lib/metrics";

export const metadata: Metadata = { title: "Config" };

function ToggleButton({ action, id, disabled, label }: { action: (fd: FormData) => Promise<void>; id: string; disabled: boolean; label: string }) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="disable" value={disabled ? "0" : "1"} />
      <button type="submit" className="press rounded-full border border-line px-3 py-1 text-xs font-semibold hover:bg-surface-2" aria-label={label}>
        {disabled ? "Restaurar" : "Dar de baja"}
      </button>
    </form>
  );
}

export default async function ConfigPage({ searchParams }: PageProps<"/config">) {
  const session = await getSession();
  if (session.status !== "ok" || session.user.role !== "admin") {
    return <EmptyState title="Solo el administrador puede ver Config" />;
  }
  const current = quarterOf(todayCordoba());
  const quarter = resolveQuarter((await searchParams).q, current);
  const db = await getDb();
  const [{ objectives, keyResults }, pinned, settingsRows] = await Promise.all([
    getQuarterForConfig(quarter),
    getPinnedMetrics(),
    settingsStatement(db).all<{ key: string; value: string }>(),
  ]);
  const map = toSettingsMap(settingsRows.results);
  const okr = okrSettings(map);
  const commercial = commercialSettings(map);
  const pinnedRows = METRICS.map((m, i) => {
    const p = pinned.find((x) => x.metric_key === m.key);
    const target = p?.target_value ?? null;
    return {
      key: m.key,
      label: m.label,
      help: m.help,
      format: m.format,
      pinned: Boolean(p),
      sort: p?.sort ?? i,
      target: target != null && m.format === "money" ? target / 100 : target,
    };
  });

  return (
    <>
      <PageHeader title="Config">
        <QuarterNav quarter={quarter} current={current} path="/config" />
      </PageHeader>

      <h2 className="font-display mb-3 text-2xl font-bold tracking-wide">Objetivos y Key Results del {quarterLabel(quarter)}</h2>
      <p className="mb-6 max-w-2xl text-sm text-muted">
        Nada se borra: lo que se da de baja deja de verse en el Dash y se puede restaurar. Cada cambio queda en el historial.
      </p>

      <div className="flex flex-col gap-5">
        {objectives.map((o, i) => {
          const off = Boolean(o.disabled_at);
          const krs = keyResults.filter((k) => k.objective_id === o.id);
          return (
            <section key={o.id} className={`card animate-fade-up stagger p-5 ${off ? "opacity-60" : ""}`} style={{ "--i": i } as React.CSSProperties}>
              <header className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-accent-strong uppercase">{VERTICAL_LABEL[o.vertical]}</p>
                  <h3 className="text-lg font-bold">
                    {o.title} {off && <span className="text-sm font-semibold text-muted">(dado de baja)</span>}
                  </h3>
                  {o.description && <p className="text-sm text-muted">{o.description}</p>}
                </div>
                <ToggleButton action={toggleObjectiveAction} id={o.id} disabled={off} label={`${off ? "Restaurar" : "Dar de baja"} el objetivo ${o.title}`} />
              </header>

              {!off && (
                <>
                  <details className="mt-3">
                    <summary className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-accent-strong">
                      <Pencil aria-hidden className="size-3.5" /> Editar objetivo
                    </summary>
                    <div className="mt-3">
                      <ObjectiveForm quarter={quarter} defaults={o} idPrefix={`o-${o.id}`} />
                    </div>
                  </details>

                  <ul className="mt-4 flex flex-col divide-y divide-line border-t border-line">
                    {krs.length === 0 && <li className="py-3 text-sm text-muted">Sin Key Results todavía.</li>}
                    {krs.map((k) => {
                      const krOff = Boolean(k.disabled_at);
                      return (
                        <li key={k.id} className={`py-3 ${krOff ? "opacity-60" : ""}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-semibold">
                                {k.title} {krOff && <span className="text-xs text-muted">(dado de baja)</span>}
                              </p>
                              <p className="text-xs text-muted">
                                {KR_TYPE_LABEL[k.type]}
                                {k.type === "yesno"
                                  ? ` · fecha objetivo ${k.target_date ? formatShortDate(k.target_date) : "fin del Q"}`
                                  : ` · de ${formatNumber(k.start_value, k.unit)} a ${formatNumber(k.target_value, k.unit)}`}
                              </p>
                            </div>
                            <ToggleButton action={toggleKeyResultAction} id={k.id} disabled={krOff} label={`${krOff ? "Restaurar" : "Dar de baja"} el Key Result ${k.title}`} />
                          </div>
                          {!krOff && k.type !== "auto" && (
                            <details className="mt-2">
                              <summary className="cursor-pointer text-xs font-semibold text-accent-strong">Editar Key Result</summary>
                              <div className="mt-3">
                                <KeyResultForm objectiveId={o.id} defaults={{ ...k, type: k.type }} idPrefix={`k-${k.id}`} />
                              </div>
                            </details>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  <details className="mt-2 rounded-xl bg-tint p-3">
                    <summary className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold">
                      <Plus aria-hidden className="size-4" /> Agregar Key Result
                    </summary>
                    <div className="mt-3">
                      <KeyResultForm objectiveId={o.id} idPrefix={`new-kr-${o.id}`} />
                    </div>
                  </details>
                </>
              )}
            </section>
          );
        })}

        <section className="card leaf p-5" id="nuevo-objetivo">
          <h3 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <Plus aria-hidden className="size-5" /> {objectives.length ? "Agregar otro objetivo" : "Cargar el primer objetivo"}
          </h3>
          <ObjectiveForm quarter={quarter} idPrefix="new-objective" />
        </section>
      </div>

      <h2 className="font-display mt-10 mb-3 text-2xl font-bold tracking-wide" id="metricas">
        Métricas ancladas
      </h2>
      <section className="card p-5">
        <PinnedMetricsForm rows={pinnedRows} max={MAX_PINNED} />
      </section>

      <h2 className="font-display mt-10 mb-3 text-2xl font-bold tracking-wide" id="ajustes">
        Ajustes
      </h2>
      <section className="card p-5">
        <SettingsForm
          defaults={{
            reference_rate_usd_ars: commercial.rateUsdArs,
            weekly_worked_leads_goal: commercial.weeklyGoal,
            lead_stalled_days: commercial.stalledDays,
            kr_stale_days: okr.krStaleDays,
            yesno_warning_days: okr.yesnoWarningDays,
            threshold_yellow: okr.thresholds.yellow,
            threshold_red: okr.thresholds.red,
          }}
        />
      </section>
    </>
  );
}
