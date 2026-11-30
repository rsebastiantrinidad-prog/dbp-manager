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
import { financeSettings } from "@/lib/db/settings";
import { getFinanceCatalogs, listAccountsForConfig } from "@/lib/db/finance";
import { toggleAccountAction, toggleRecurringAction } from "@/app/actions/finance";
import { formatMoney } from "@/lib/money";
import { monthOf } from "@/lib/finance";
import { AccountForm, CapForm, RecurringForm } from "./finance-forms";
import { getFocus, getWorkData } from "@/lib/db/ops";
import { CHANNELS } from "@/lib/linear/map";
import { MarketingSettingsForm, SectorForm } from "../operaciones/_components/forms";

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
  const [{ objectives, keyResults }, pinned, settingsRows, finance, financeCats, work, focus] = await Promise.all([
    getQuarterForConfig(quarter),
    getPinnedMetrics(),
    settingsStatement(db).all<{ key: string; value: string }>(),
    listAccountsForConfig(),
    getFinanceCatalogs(),
    getWorkData(),
    getFocus(session.user.email, todayCordoba()),
  ]);
  // Sectores: los focos de PoM, con lo que ya se configuró en el manager.
  const sectors = [
    ...focus.focos.map((f) => {
      const saved = work.sectors.find((x) => x.foco_id === f.id);
      return { foco_id: f.id, name: f.name, vertical: saved?.vertical ?? null, weekly_goal: saved?.weekly_goal ?? null };
    }),
    ...work.sectors.filter((x) => !focus.focos.some((f) => f.id === x.foco_id)),
  ];
  const map = toSettingsMap(settingsRows.results);
  const okr = okrSettings(map);
  const commercial = commercialSettings(map);
  const fin = financeSettings(map);
  const categoryLabel = (kind: string, key: string) =>
    (kind === "income" ? financeCats.catalogs.incomeCategories : financeCats.catalogs.expenseCategories).find((c) => c.key === key)?.label ?? key;
  const metricOptions = METRICS.map((m) => ({ key: m.key, label: m.label, group: VERTICAL_LABEL[m.vertical] }));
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
                                {k.type === "auto" && ` · ${METRICS.find((m) => m.key === k.metric_key)?.label ?? k.metric_key}`}
                              </p>
                            </div>
                            <ToggleButton action={toggleKeyResultAction} id={k.id} disabled={krOff} label={`${krOff ? "Restaurar" : "Dar de baja"} el Key Result ${k.title}`} />
                          </div>
                          {!krOff && (
                            <details className="mt-2">
                              <summary className="cursor-pointer text-xs font-semibold text-accent-strong">Editar Key Result</summary>
                              <div className="mt-3">
                                <KeyResultForm objectiveId={o.id} defaults={{ ...k, type: k.type }} idPrefix={`k-${k.id}`} metrics={metricOptions} />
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
                      <KeyResultForm objectiveId={o.id} idPrefix={`new-kr-${o.id}`} metrics={metricOptions} />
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

      <h2 className="font-display mt-10 mb-3 text-2xl font-bold tracking-wide" id="finanzas">
        Finanzas
      </h2>
      <div className="flex flex-col gap-5">
        <section className="card p-5">
          <h3 className="mb-3 text-lg font-bold">Tope de monotributo</h3>
          <CapForm cap={fin.cap} yellow={fin.capThresholds.yellow} red={fin.capThresholds.red} months={fin.capMonthsWarning} />
        </section>
        <section className="card p-5">
          <h3 className="mb-1 text-lg font-bold">Cuentas</h3>
          <p className="mb-3 text-sm text-muted">El saldo inicial es el que tenía la cuenta ese día; los movimientos anteriores no se suman.</p>
          <ul className="flex flex-col divide-y divide-line">
            {finance.accounts.map((a) => (
              <li key={a.id} className={`py-3 ${a.disabled_at ? "opacity-60" : ""}`}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="font-semibold">
                    {a.name} <span className="text-xs text-muted">· saldo inicial {formatMoney(a.opening_balance, a.currency, { decimals: false })} al {a.opening_date}</span>
                    {a.disabled_at && <span className="text-xs text-muted"> (dada de baja)</span>}
                  </p>
                  <ToggleButton action={toggleAccountAction} id={a.id} disabled={Boolean(a.disabled_at)} label={`${a.disabled_at ? "Restaurar" : "Dar de baja"} la cuenta ${a.name}`} />
                </div>
                {!a.disabled_at && (
                  <details>
                    <summary className="cursor-pointer text-xs font-semibold text-accent-strong">Editar cuenta</summary>
                    <div className="mt-3">
                      <AccountForm account={a} />
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ul>
          <details className="mt-3 rounded-xl bg-tint p-3">
            <summary className="cursor-pointer text-sm font-semibold">Agregar cuenta</summary>
            <div className="mt-3">
              <AccountForm />
            </div>
          </details>
        </section>
        <section className="card p-5">
          <h3 className="mb-1 text-lg font-bold">Movimientos recurrentes</h3>
          <p className="mb-3 text-sm text-muted">Cada mes generan su movimiento pendiente (por ejemplo, la cuota del monotributo o una suscripción).</p>
          <ul className="mb-3 flex flex-col divide-y divide-line">
            {finance.recurrings.length === 0 && <li className="py-2 text-sm text-muted">Sin recurrentes todavía.</li>}
            {finance.recurrings.map((r) => (
              <li key={r.id} className={`flex flex-wrap items-center justify-between gap-2 py-2 ${r.disabled_at ? "opacity-60" : ""}`}>
                <p className="text-sm">
                  <span className="font-semibold">{r.description}</span> · {r.kind === "income" ? "Ingreso" : "Egreso"} de {formatMoney(r.amount, r.currency, { decimals: false })} el día {r.day_of_month} · {categoryLabel(r.kind, r.category_key)} · desde {r.start_month}
                  {r.end_month ? ` hasta ${r.end_month}` : ""}
                  {r.disabled_at && " (dado de baja)"}
                </p>
                <ToggleButton action={toggleRecurringAction} id={r.id} disabled={Boolean(r.disabled_at)} label={`${r.disabled_at ? "Restaurar" : "Dar de baja"} ${r.description}`} />
              </li>
            ))}
          </ul>
          <details className="rounded-xl bg-tint p-3">
            <summary className="cursor-pointer text-sm font-semibold">Agregar recurrente</summary>
            <div className="mt-3">
              <RecurringForm
                accounts={finance.accounts.filter((a) => !a.disabled_at).map((a) => ({ id: a.id, name: a.name }))}
                incomeCategories={financeCats.catalogs.incomeCategories}
                expenseCategories={financeCats.catalogs.expenseCategories}
                month={monthOf(todayCordoba())}
              />
            </div>
          </details>
        </section>
      </div>

      <h2 className="font-display mt-10 mb-3 text-2xl font-bold tracking-wide" id="operaciones">
        Operaciones
      </h2>
      <section className="card p-5">
        <h3 className="mb-1 text-lg font-bold">Sectores de PoM</h3>
        <p className="mb-3 text-sm text-muted">Asociá cada foco de PoM con una vertical y, si querés, una meta semanal de bloques.</p>
        {sectors.length === 0 ? (
          <p className="text-sm text-muted">{focus.available ? "No hay focos en PoM para tu cuenta." : "PoM no está disponible en este entorno (se lee de su base en producción)."}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {sectors.map((x) => (
              <li key={x.foco_id} className="py-3">
                <SectorForm focoId={x.foco_id} name={x.name} vertical={x.vertical} weeklyGoal={x.weekly_goal} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <h2 className="font-display mt-10 mb-3 text-2xl font-bold tracking-wide" id="marketing">
        Marketing
      </h2>
      <section className="card p-5">
        <MarketingSettingsForm channels={CHANNELS} goals={work.settings.channelGoals} unmeasuredDays={work.settings.unmeasuredDays} deliverableWindow={work.settings.deliverableWindow} />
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
