import Link from "next/link";
import { ArrowRight, CircleAlert, CircleCheck, Eye } from "lucide-react";
import { formatShortDate } from "@/lib/format";
import { addDays, daysBetween, type IsoDate } from "@/lib/time";
import { monthLabel } from "@/lib/finance";
import { positionIn, type Coverage, type FunnelStep, type Health, type Timeline, type WeekPoint, type WinRate } from "@/lib/ceo";
import { BarList, ChartCard, ColumnChart, CoverageBar, DataTable, Funnel, Legend, Sparkline } from "./charts";

/** Montos compactos en pesos: "$ 3,9 M", "$ 850 mil". */
export function moneyShort(cents: number): string {
  const v = cents / 100;
  const abs = Math.abs(v);
  const f = (n: number, d: number) => n.toLocaleString("es-AR", { maximumFractionDigits: d });
  const s = abs >= 1e6 ? `${f(abs / 1e6, 1)} M` : abs >= 1e3 ? `${f(abs / 1e3, 0)} mil` : f(abs, 0);
  return `${v < 0 ? "−" : ""}$ ${s}`;
}
const weekLabel = (w: IsoDate) => formatShortDate(w);

// ---------------------------------------------------------------------------
// Salud por vertical
// ---------------------------------------------------------------------------

export interface VerticalPulse {
  key: string;
  label: string;
  href: string;
  health: Health;
  items: number;
  headline: string;
}

const HEALTH = {
  good: { Icon: CircleCheck, label: "En orden", cls: "bg-ok-soft text-ok" },
  watch: { Icon: Eye, label: "Mirar", cls: "bg-warn-bg text-warn" },
  act: { Icon: CircleAlert, label: "Actuar", cls: "bg-bad-soft text-bad" },
} as const;

/** Un vistazo por vertical: estado con ícono y texto, lo más importante y el link para resolverlo. */
export function PulseStrip({ pulses }: { pulses: VerticalPulse[] }) {
  return (
    <ul className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Salud por vertical">
      {pulses.map((p) => {
        const h = HEALTH[p.health];
        return (
          <li key={p.key}>
            <Link href={p.href} className="card press group flex h-full flex-col gap-2 p-4 hover:border-accent-line">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold">{p.label}</span>
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${h.cls}`}>
                  <h.Icon aria-hidden className="size-3.5" />
                  {h.label}
                </span>
              </div>
              <p className="text-xs text-muted">{p.headline}</p>
              <span className="mt-auto inline-flex items-center gap-1 text-xs font-semibold text-accent-strong">
                {p.items ? `${p.items} para atender` : "Ver detalle"}
                <ArrowRight aria-hidden className="size-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Finanzas: aire y flujo de caja
// ---------------------------------------------------------------------------

export function AirCard({ runway, cash, series, missingRate }: { runway: number | null; cash: number; series: { month: string; cents: number }[]; missingRate: boolean }) {
  return (
    <ChartCard title="¿Cuánto aire tengo?" question="Meses que alcanza la caja al gasto promedio de los últimos 3 meses" className="xl:col-span-5">
      <div className="flex flex-wrap items-end gap-6">
        <div>
          <p className="font-display text-6xl leading-none font-bold">{runway == null ? "—" : runway.toLocaleString("es-AR", { maximumFractionDigits: 1 })}</p>
          <p className="text-sm text-muted">{runway == null ? "sin gastos para medir" : "meses de runway"}</p>
        </div>
        <div>
          <p className="font-display text-3xl leading-none font-bold">{moneyShort(cash)}</p>
          <p className="text-sm text-muted">en caja hoy</p>
        </div>
      </div>
      <Sparkline tall values={series.map((s) => s.cents)} labels={series.map((s) => monthLabel(s.month))} format={moneyShort} caption="Caja al cierre de cada mes, últimos 6 meses" />
      <div className="flex justify-between text-[11px] text-muted">
        <span className="capitalize">{monthLabel(series[0].month)}</span>
        <span className="capitalize">{monthLabel(series[series.length - 1].month)} (hoy)</span>
      </div>
      {missingRate && <p className="text-xs text-warn">Sin cotización de referencia: los dólares no suman a la caja.</p>}
      <DataTable caption="Caja al cierre de cada mes" head={["Mes", "Caja"]} rows={series.map((s) => [monthLabel(s.month), moneyShort(s.cents)])} />
    </ChartCard>
  );
}

export function CashFlowCard({ months }: { months: { month: string; collected: number; expenses: number; projected: boolean }[] }) {
  const firstProjected = months.findIndex((m) => m.projected);
  return (
    <ChartCard
      title="¿Entra más de lo que sale?"
      question="Cobrado y egresos de los últimos 6 meses, y lo esperado para los próximos 3"
      className="xl:col-span-7"
      action={<Legend items={[{ label: "Cobrado", color: "1" }, { label: "Egresos", color: "2" }, { label: "Proyección", color: "muted", projected: true }]} />}
    >
      <ColumnChart
        caption="Flujo de caja mensual"
        categories={months.map((m) => monthLabel(m.month))}
        series={[
          { key: "in", label: "cobrado", color: "1", values: months.map((m) => m.collected) },
          { key: "out", label: "egresos", color: "2", values: months.map((m) => m.expenses) },
        ]}
        projectedFrom={firstProjected < 0 ? undefined : firstProjected}
        format={moneyShort}
      />
      <DataTable
        caption="Flujo de caja mensual"
        head={["Mes", "Cobrado", "Egresos", "Neto"]}
        rows={months.map((m) => [`${monthLabel(m.month)}${m.projected ? " (proy.)" : ""}`, moneyShort(m.collected), moneyShort(m.expenses), moneyShort(m.collected - m.expenses)])}
      />
    </ChartCard>
  );
}

export function CoverageCard({ c }: { c: Coverage }) {
  const ok = c.pct != null && c.pct >= 100;
  return (
    <ChartCard title="¿Alcanza lo que viene?" question={`Cobros esperados y pipeline contra el gasto de los próximos ${c.months} meses`} className="xl:col-span-5">
      <div className="flex items-end gap-3">
        <p className="font-display text-6xl leading-none font-bold">{c.pct == null ? "—" : `${Math.round(c.pct)}%`}</p>
        <p className={`mb-1 text-sm font-semibold ${ok ? "text-ok" : "text-warn"}`}>{c.pct == null ? "sin gastos para medir" : ok ? "cubierto" : `faltan ${moneyShort(c.target - c.confirmed - c.weighted)}`}</p>
      </div>
      <CoverageBar
        caption="Cobertura de los próximos meses"
        target={c.target}
        format={moneyShort}
        parts={[
          { label: "cobros esperados", value: c.confirmed, color: "1" },
          { label: "pipeline ponderado", value: c.weighted, color: "2" },
        ]}
      />
      <Legend items={[{ label: `Cobros esperados ${moneyShort(c.confirmed)}`, color: "1" }, { label: `Pipeline ponderado ${moneyShort(c.weighted)}`, color: "2" }]} />
      <p className="text-xs text-muted">Indicador adelantado: avisa semanas antes de que falte la caja. La meta es {moneyShort(c.target)} (gasto promedio × {c.months}).</p>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// Comercial
// ---------------------------------------------------------------------------

export function FunnelCard({ steps, win, pipeline, className = "xl:col-span-7" }: { steps: FunnelStep[]; win: WinRate; pipeline: number; className?: string }) {
  return (
    <ChartCard title="¿El embudo empuja?" question={`Leads que pasaron por cada etapa en los últimos ${win.days} días y cuántos avanzaron`} className={className}>
      <div className="flex flex-wrap gap-6">
        <div>
          <p className="font-display text-4xl leading-none font-bold">{win.rate == null ? "—" : `${Math.round(win.rate)}%`}</p>
          <p className="text-xs text-muted">tasa de cierre ({win.won} ganados, {win.lost} perdidos)</p>
        </div>
        <div>
          <p className="font-display text-4xl leading-none font-bold">{moneyShort(pipeline)}</p>
          <p className="text-xs text-muted">pipeline ponderado</p>
        </div>
      </div>
      <Funnel
        caption="Embudo comercial"
        steps={steps.map((s) => ({ label: s.label, value: s.reached, conversion: s.conversion }))}
      />
      <DataTable caption="Embudo comercial" head={["Etapa", "Llegaron", "Avanzó"]} rows={steps.map((s) => [s.label, s.reached, s.conversion == null ? "—" : `${Math.round(s.conversion)}%`])} />
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// Operaciones: línea de tiempo de entregas
// ---------------------------------------------------------------------------

export function TimelineCard({ t }: { t: Timeline }) {
  const weeks = Math.round((daysBetween(t.start, t.end) + 1) / 7);
  const todayPos = positionIn(t.today, t.start, t.end);
  const pct = (d: IsoDate) => `${(positionIn(d, t.start, t.end) ?? 0) * 100}%`;
  return (
    <ChartCard
      title="¿Qué entrego y cuándo?"
      question="Proyectos en curso y sus hitos en las próximas 10 semanas"
      className="xl:col-span-12"
      action={
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <li className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block size-2.5 rotate-45 rounded-[2px] bg-chart-2" />Hito</li>
          <li className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block size-2.5 rotate-45 rounded-[2px] bg-chart-1" />Hito completo</li>
          <li className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block size-2.5 rotate-45 rounded-[2px] bg-bad" />Hito vencido</li>
          <li className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block h-3 w-[2px] bg-violet" />Hoy</li>
        </ul>
      }
    >
      {t.rows.length === 0 ? (
        <p className="text-sm text-muted">No hay proyectos en curso en Linear.</p>
      ) : (
        <div className="chart">
          <div className="grid grid-cols-[minmax(8rem,14rem)_1fr] gap-x-4">
            <span />
            <div className="relative mb-1 flex text-[11px] text-muted">
              {Array.from({ length: weeks }, (_, i) => (
                <span key={i} className="flex-1 border-l border-chart-grid pl-1">{formatShortDate(addDays(t.start, i * 7))}</span>
              ))}
            </div>
            {t.rows.map((r) => {
              const barStart = r.milestones.length ? r.milestones.map((m) => m.date).sort()[0] : t.start;
              const from = barStart < t.start ? t.start : barStart;
              const to = r.target == null ? t.end : r.target > t.end ? t.end : r.target < t.start ? t.start : r.target;
              return (
                <div key={r.id} className="contents">
                  <Link href={`/operaciones?tab=proyectos&proyecto=${r.id}`} className="truncate py-2 text-sm font-semibold hover:underline">
                    {r.name}
                    <span className={`block text-[11px] font-normal ${r.late ? "text-bad" : "text-muted"}`}>
                      {r.late ? "Atrasado" : r.target ? `Vence ${formatShortDate(r.target)}` : "Sin fecha objetivo"} · {Math.round(r.progress * 100)}%
                    </span>
                  </Link>
                  <div className="relative my-2 h-8 rounded-md bg-chart-track">
                    <div
                      className="absolute top-2.5 h-3 rounded-full"
                      style={{ left: pct(from), width: `calc(${pct(to)} - ${pct(from)})`, background: r.late ? "var(--bad)" : "var(--chart-1)", opacity: r.target ? 0.85 : 0.35 }}
                      data-tip={`${Math.round(r.progress * 100)}%|de tareas hechas · ${r.name}\n${r.target ? `Fecha límite ${formatShortDate(r.target)}` : "Sin fecha objetivo"}`}
                    />
                    {r.milestones.filter((m) => positionIn(m.date, t.start, t.end) != null).map((m) => (
                      <span
                        key={m.id}
                        className={`absolute top-2.5 size-3 -translate-x-1/2 rotate-45 rounded-[2px] ring-2 ring-surface ${m.late ? "bg-bad" : m.done ? "bg-chart-1" : "bg-chart-2"}`}
                        style={{ left: pct(m.date) }}
                        data-tip={`${formatShortDate(m.date)}|${m.name}\n${m.done ? "Completo" : m.late ? "Vencido" : "Pendiente"}`}
                      />
                    ))}
                    {todayPos != null && <span aria-hidden className="absolute -top-1 -bottom-1 w-[2px] bg-violet" style={{ left: `${todayPos * 100}%` }} />}
                  </div>
                </div>
              );
            })}
          </div>
          <DataTable
            caption="Proyectos e hitos"
            head={["Proyecto", "Fecha límite", "Hitos pendientes"]}
            rows={t.rows.map((r) => [r.name, r.target ? formatShortDate(r.target) : "Sin fecha", r.milestones.filter((m) => !m.done).map((m) => `${m.name} (${formatShortDate(m.date)})`).join(", ") || "—"])}
          />
        </div>
      )}
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// Tiempo y Marketing
// ---------------------------------------------------------------------------

export function FocusCard({ weeks, sectors, goal, available }: { weeks: WeekPoint[]; sectors: { label: string; value: number }[]; goal: number | null; available: boolean }) {
  const current = weeks[weeks.length - 1]?.value ?? 0;
  return (
    <ChartCard title="¿Dónde pongo mi tiempo?" question="Bloques de foco de PoM por semana (la capacidad es el límite de una empresa de una persona)" className="xl:col-span-6">
      {!available ? (
        <p className="text-sm text-muted">Los bloques se leen de PoM; en este entorno no hay datos disponibles.</p>
      ) : (
        <>
          <p className="font-display text-4xl leading-none font-bold">
            {current} <span className="text-base font-semibold text-muted">bloques esta semana{goal ? ` de ${goal}` : ""}</span>
          </p>
          <ColumnChart
            caption="Bloques de foco por semana"
            categories={weeks.map((w) => weekLabel(w.week))}
            series={[{ key: "b", label: "bloques", color: "1", values: weeks.map((w) => w.value) }]}
            target={goal ? { value: goal, label: `Meta ${goal}` } : undefined}
            format={(n) => String(Math.round(n))}
            height={170}
          />
          {sectors.length > 0 && (
            <>
              <p className="text-xs font-semibold text-muted">Esta semana por sector</p>
              <BarList rows={sectors} format={(n) => String(n)} />
            </>
          )}
          <DataTable caption="Bloques de foco por semana" head={["Semana", "Bloques"]} rows={weeks.map((w) => [weekLabel(w.week), w.value])} />
        </>
      )}
    </ChartCard>
  );
}

export function VisibilityCard({ weeks, goal, origins }: { weeks: WeekPoint[]; goal: number; origins: { label: string; value: number }[] }) {
  return (
    <ChartCard title="¿Me ven? ¿Y eso trae leads?" question="Piezas publicadas por semana y de dónde llegaron los leads en los últimos 90 días" className="xl:col-span-6">
      <ColumnChart
        caption="Piezas publicadas por semana"
        categories={weeks.map((w) => weekLabel(w.week))}
        series={[{ key: "p", label: "piezas", color: "2", values: weeks.map((w) => w.value) }]}
        target={goal ? { value: goal, label: `Meta ${goal}` } : undefined}
        format={(n) => String(Math.round(n))}
        height={170}
      />
      <p className="text-xs font-semibold text-muted">Leads por origen (90 días)</p>
      {origins.length ? <BarList rows={origins} format={(n) => String(n)} /> : <p className="text-sm text-muted">Sin leads nuevos en los últimos 90 días.</p>}
      <DataTable caption="Piezas publicadas por semana" head={["Semana", "Piezas"]} rows={weeks.map((w) => [weekLabel(w.week), w.value])} />
    </ChartCard>
  );
}
