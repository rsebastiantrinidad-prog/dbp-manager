import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ChevronLeft, ChevronRight, CircleX, ExternalLink } from "lucide-react";
import { getWorkData } from "@/lib/db/ops";
import { getCommercialData } from "@/lib/db/leads";
import { getPinnedMetrics } from "@/lib/db/metrics";
import {
  CHANNEL_ORIGIN,
  PIECE_STATUS_LABEL,
  interactions,
  isLatePiece,
  isUnmeasured,
  latestMetrics,
  marketingAttention,
  pieceStatus,
  publishedDay,
  weeklyByChannel,
  type Piece,
} from "@/lib/marketing";
import { computeMarketingMetrics, metricByKey } from "@/lib/metrics";
import { addMonths, monthBounds, monthLabel, monthOf } from "@/lib/finance";
import { dayOf } from "@/lib/commercial";
import { formatNumber, formatShortDate } from "@/lib/format";
import { addDays, isIsoDate, todayCordoba, weekStart } from "@/lib/time";
import { PageHeader } from "../_components/page-header";
import { MetricCards } from "../_components/metric-cards";
import { ProgressBar } from "../_components/progress-bar";
import { AttentionList } from "../_components/attention-list";
import { hrefWith, type Params } from "../comercial/_components/url";
import { SidePanel } from "../finanzas/_components/panel";
import { SyncStatus } from "../operaciones/_components/sync-status";
import { PieceMetricForm } from "../operaciones/_components/forms";

export const metadata: Metadata = { title: "Marketing" };

const TABS = [
  { key: "resumen", label: "Resumen" },
  { key: "calendario", label: "Calendario" },
  { key: "piezas", label: "Piezas" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const MODULE_DEFAULT = ["pieces_published_week", "plan_compliance_week", "pieces_late", "interactions_per_piece", "pieces_unmeasured"];
const STATUS_CLASS = { idea: "bg-surface-2", planned: "bg-accent-soft text-accent-ink", production: "bg-warn-bg text-warn", published: "bg-ok-soft text-ok", canceled: "bg-surface-2 text-muted line-through" } as const;

function Card({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      <h2 className="font-display mb-3 text-2xl font-bold tracking-wide">{title}</h2>
      {children}
    </section>
  );
}

/** Día en que una pieza va en el calendario: el de publicación o el planificado. */
const calendarDay = (p: Piece) => publishedDay(p) ?? p.planned_date;

export default async function MarketingPage({ searchParams }: PageProps<"/marketing">) {
  await connection();
  const params = (await searchParams) as Params;
  const tab: Tab = TABS.some((t) => t.key === params.tab) ? (params.tab as Tab) : "resumen";
  const today = todayCordoba();
  const [work, pinned] = await Promise.all([getWorkData(), getPinnedMetrics()]);
  const latest = latestMetrics(work.pieceMetrics);
  const closeHref = hrefWith(params, { pieza: undefined }, "/marketing");
  const pieceHref = (id: string) => hrefWith(params, { pieza: id }, "/marketing");

  return (
    <>
      <PageHeader title="Marketing" />
      <nav aria-label="Solapas de Marketing" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <Link key={t.key} href={t.key === "resumen" ? "/marketing" : `/marketing?tab=${t.key}`} aria-current={tab === t.key ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold whitespace-nowrap ${tab === t.key ? "border-primary text-foreground" : "border-transparent text-muted hover:text-foreground"}`}>
            {t.label}
          </Link>
        ))}
      </nav>
      <SyncStatus sync={work.sync} hasKey={work.hasLinearKey} />

      {tab === "resumen" && <Resumen work={work} pinned={pinned} today={today} latest={latest} />}
      {tab === "calendario" && <Calendario work={work} params={params} today={today} pieceHref={pieceHref} />}
      {tab === "piezas" && <Piezas work={work} params={params} today={today} latest={latest} pieceHref={pieceHref} />}

      {typeof params.pieza === "string" && <PiecePanel id={params.pieza} work={work} today={today} closeHref={closeHref} />}
    </>
  );
}

async function Resumen({ work, pinned, today, latest }: { work: Awaited<ReturnType<typeof getWorkData>>; pinned: Awaited<ReturnType<typeof getPinnedMetrics>>; today: string; latest: ReturnType<typeof latestMetrics> }) {
  const metrics = computeMarketingMetrics({ pieces: work.pieces, metrics: work.pieceMetrics, channelGoals: work.settings.channelGoals, unmeasuredDays: work.settings.unmeasuredDays }, today);
  const modulePinned = pinned.filter((p) => metricByKey(p.metric_key)?.vertical === "marketing");
  const cards = modulePinned.length ? modulePinned : MODULE_DEFAULT.map((metric_key, sort) => ({ metric_key, sort, target_value: null }));
  const channels = weeklyByChannel(work.pieces, work.settings.channelGoals, today, work.settings.okr.thresholds);
  const attention = marketingAttention(work.pieces, latest, today, work.settings.unmeasuredDays).map((a) => ({ ...a, key: `${a.kind}-${a.id}`, href: `/marketing?tab=piezas&pieza=${a.id}` }));
  // Leads nuevos del mes por canal, tomados de Comercial (origen del lead).
  const commercial = await getCommercialData(today);
  const month = monthBounds(monthOf(today));
  const leadsByChannel = Object.entries(CHANNEL_ORIGIN).map(([channel, origin]) => ({
    channel,
    leads: commercial.leads.filter((l) => l.origin_key === origin && dayOf(l.created_at) >= month.start && dayOf(l.created_at) <= month.end).length,
  }));
  return (
    <div className="flex flex-col gap-6">
      <MetricCards pinned={cards} values={metrics} today={today} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <Card title="Piezas de la semana contra la meta">
            <ul className="flex flex-col gap-3">
              {channels.map((c) => (
                <li key={c.channel}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-semibold">{c.channel}</span>
                    <span>{c.published}{c.goal ? ` / ${c.goal}` : " (sin meta)"}</span>
                  </div>
                  {c.goal > 0 && <ProgressBar value={c.progress} light={c.light} label={`Piezas de ${c.channel}`} />}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">Las metas por canal se configuran en <Link href="/config#marketing" className="underline">Config</Link>.</p>
          </Card>
          <Card title={`Leads por canal (${monthLabel(monthOf(today))})`}>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted"><tr><th className="py-1 font-semibold">Canal</th><th className="py-1 text-right font-semibold">Leads nuevos</th></tr></thead>
              <tbody className="divide-y divide-line">{leadsByChannel.map((r) => <tr key={r.channel}><td className="py-1.5">{r.channel}</td><td className="py-1.5 text-right font-semibold">{r.leads}</td></tr>)}</tbody>
            </table>
            <p className="mt-2 text-xs text-muted">Según el origen del lead en Comercial.</p>
          </Card>
        </div>
        <Card title="Necesitan atención">
          <AttentionList items={attention} />
        </Card>
      </div>
    </div>
  );
}

const DAY = new Intl.DateTimeFormat("es-AR", { weekday: "short", day: "numeric", timeZone: "UTC" });

function Calendario({ work, params, today, pieceHref }: { work: Awaited<ReturnType<typeof getWorkData>>; params: Params; today: string; pieceHref: (id: string) => string }) {
  const view = params.vista === "mes" ? "mes" : "semana";
  const anchor = typeof params.desde === "string" && isIsoDate(params.desde) ? params.desde : today;
  let days: string[];
  let prev: string;
  let next: string;
  let title: string;
  if (view === "semana") {
    const start = weekStart(anchor);
    days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    prev = addDays(start, -7);
    next = addDays(start, 7);
    title = `Semana del ${formatShortDate(start)}`;
  } else {
    const m = monthOf(anchor);
    const b = monthBounds(m);
    const start = weekStart(b.start);
    const count = Math.ceil((Date.parse(b.end) - Date.parse(start)) / 86_400_000 / 7 + 0.01) * 7;
    days = Array.from({ length: count }, (_, i) => addDays(start, i));
    prev = monthBounds(addMonths(m, -1)).start;
    next = monthBounds(addMonths(m, 1)).start;
    title = monthLabel(m);
  }
  const month = monthOf(anchor);
  const link = (o: Params) => hrefWith(params, { pieza: undefined, ...o }, "/marketing");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={link({ desde: prev })} className="press grid size-8 place-items-center rounded-full border border-line" aria-label="Anterior"><ChevronLeft aria-hidden className="size-4" /></Link>
          <span className="min-w-36 rounded-full bg-surface-2 px-3 py-1 text-center text-sm font-semibold capitalize">{title}</span>
          <Link href={link({ desde: next })} className="press grid size-8 place-items-center rounded-full border border-line" aria-label="Siguiente"><ChevronRight aria-hidden className="size-4" /></Link>
        </div>
        <div className="flex gap-1 text-sm">
          <Link href={link({ vista: undefined })} aria-current={view === "semana" ? "page" : undefined} className={`rounded-full px-3 py-1 font-semibold ${view === "semana" ? "bg-primary text-primary-fg" : "border border-line"}`}>Semana</Link>
          <Link href={link({ vista: "mes" })} aria-current={view === "mes" ? "page" : undefined} className={`rounded-full px-3 py-1 font-semibold ${view === "mes" ? "bg-primary text-primary-fg" : "border border-line"}`}>Mes</Link>
        </div>
      </div>
      <div className={`grid gap-2 ${view === "semana" ? "md:grid-cols-7" : "grid-cols-7"}`}>
        {days.map((d) => {
          const pieces = work.pieces.filter((p) => calendarDay(p) === d && pieceStatus(p) !== "canceled");
          const outside = view === "mes" && monthOf(d) !== month;
          return (
            <section key={d} className={`card min-h-24 p-2 ${d === today ? "outline-2 outline-primary" : ""} ${outside ? "bg-tint" : ""}`}>
              <h3 className={`mb-1 text-xs font-bold capitalize ${outside ? "text-muted" : ""}`}>{DAY.format(new Date(`${d}T12:00:00Z`))}{d === today ? " · hoy" : ""}</h3>
              <ul className="flex flex-col gap-1">
                {pieces.map((p) => {
                  const late = isLatePiece(p, today);
                  return (
                    <li key={p.id}>
                      <Link href={pieceHref(p.id)} className={`block rounded-lg px-2 py-1 text-xs ${late ? "bg-bad-soft text-bad" : STATUS_CLASS[pieceStatus(p)]}`}>
                        {late && <CircleX aria-hidden className="mr-1 inline size-3" />}
                        <span className="font-semibold">{p.channel ?? "Sin canal"}</span> · {p.title}
                        <span className="sr-only"> ({late ? "atrasada" : PIECE_STATUS_LABEL[pieceStatus(p)]})</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="flex flex-wrap gap-3 text-xs text-muted">
        {(["planned", "production", "published"] as const).map((s) => <span key={s} className={`rounded-full px-2 py-0.5 ${STATUS_CLASS[s]}`}>{PIECE_STATUS_LABEL[s]}</span>)}
        <span className="rounded-full bg-bad-soft px-2 py-0.5 text-bad"><CircleX aria-hidden className="mr-1 inline size-3" />Atrasada</span>
        <span>Las publicadas van en su día de publicación; el resto, en su fecha planificada.</span>
      </p>
    </div>
  );
}

function Piezas({ work, params, today, latest, pieceHref }: { work: Awaited<ReturnType<typeof getWorkData>>; params: Params; today: string; latest: ReturnType<typeof latestMetrics>; pieceHref: (id: string) => string }) {
  const f = {
    channel: typeof params.canal === "string" ? params.canal : "",
    format: typeof params.formato === "string" ? params.formato : "",
    pillar: typeof params.pilar === "string" ? params.pilar : "",
    status: typeof params.estado === "string" ? params.estado : "",
  };
  const options = (k: "channel" | "format" | "pillar") => [...new Set(work.pieces.map((p) => p[k]).filter((v): v is string => !!v))].sort();
  const shown = work.pieces
    .filter((p) => (!f.channel || p.channel === f.channel) && (!f.format || p.format === f.format) && (!f.pillar || p.pillar === f.pillar) && (!f.status || pieceStatus(p) === f.status))
    .sort((a, b) => (calendarDay(b) ?? "").localeCompare(calendarDay(a) ?? ""));
  const select = "rounded-xl border border-line bg-surface px-3 py-2 text-sm";
  return (
    <div className="flex flex-col gap-4">
      <form method="get" action="/marketing" className="card flex flex-wrap items-end gap-3 p-4">
        <input type="hidden" name="tab" value="piezas" />
        {([["canal", "Canal", "channel"], ["formato", "Formato", "format"], ["pilar", "Pilar", "pillar"]] as const).map(([name, label, key]) => (
          <label key={name} className="flex flex-col gap-1 text-xs font-semibold text-muted">
            {label}
            <select name={name} defaultValue={f[key]} className={select}>
              <option value="">Todos</option>
              {options(key).map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </label>
        ))}
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
          Estado
          <select name="estado" defaultValue={f.status} className={select}>
            <option value="">Todos</option>
            {Object.entries(PIECE_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <button type="submit" className="press leaf bg-primary px-4 py-2 text-sm font-semibold text-primary-fg">Filtrar</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[46rem] text-sm">
          <caption className="sr-only">Piezas de contenido</caption>
          <thead className="border-b border-line text-left text-xs text-muted">
            <tr>
              <th className="px-4 py-2 font-semibold">Pieza</th>
              <th className="px-4 py-2 font-semibold">Canal</th>
              <th className="px-4 py-2 font-semibold">Formato</th>
              <th className="px-4 py-2 font-semibold">Estado</th>
              <th className="px-4 py-2 font-semibold">Fecha</th>
              <th className="px-4 py-2 text-right font-semibold">Interacciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">{work.pieces.length ? "Ninguna pieza con esos filtros." : "No hay piezas: se cargan como tareas del proyecto Contenido en Linear."}</td></tr>}
            {shown.map((p) => {
              const late = isLatePiece(p, today);
              const m = latest.get(p.id);
              return (
                <tr key={p.id} className="hover:bg-tint">
                  <td className="px-4 py-2"><Link href={pieceHref(p.id)} className="font-semibold hover:underline">{p.title}</Link>{p.pillar && <span className="block text-xs text-muted">{p.pillar}</span>}</td>
                  <td className="px-4 py-2">{p.channel ?? "—"}</td>
                  <td className="px-4 py-2">{p.format ?? "—"}</td>
                  <td className={`px-4 py-2 ${late ? "font-semibold text-bad" : ""}`}>{late && <CircleX aria-hidden className="mr-1 inline size-3.5" />}{late ? "Atrasada" : PIECE_STATUS_LABEL[pieceStatus(p)]}</td>
                  <td className="px-4 py-2">{formatShortDate(calendarDay(p))}</td>
                  <td className="px-4 py-2 text-right">{m ? formatNumber(interactions(m)) : isUnmeasured(p, latest, today, work.settings.unmeasuredDays) ? <span className="text-warn">Sin medir</span> : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PiecePanel({ id, work, today, closeHref }: { id: string; work: Awaited<ReturnType<typeof getWorkData>>; today: string; closeHref: string }) {
  const p = work.pieces.find((x) => x.id === id);
  if (!p) return <SidePanel title="Pieza no encontrada" closeHref={closeHref}><p className="text-sm text-muted">No está en la copia de Linear.</p></SidePanel>;
  const history = work.pieceMetrics.filter((m) => m.piece_id === id).sort((a, b) => b.measured_on.localeCompare(a.measured_on));
  const rows: [string, string | null][] = [
    ["Estado", isLatePiece(p, today) ? "Atrasada" : PIECE_STATUS_LABEL[pieceStatus(p)]],
    ["Canal", p.channel],
    ["Formato", p.format],
    ["Pilar", p.pillar],
    ["Planificada", p.planned_date ? formatShortDate(p.planned_date) : null],
    ["Publicada", publishedDay(p) ? formatShortDate(publishedDay(p)) : null],
    ["En Linear", p.identifier],
  ];
  return (
    <SidePanel title={p.title} closeHref={closeHref}>
      <dl className="mb-4">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="grid grid-cols-[7rem_1fr] gap-2 py-1.5 text-sm"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      {p.url && <a href={p.url} target="_blank" rel="noreferrer noopener" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-accent-strong underline">Abrir en Linear <ExternalLink aria-hidden className="size-3.5" /></a>}
      <section className="border-t border-line py-3">
        <h3 className="mb-2 font-semibold">Cargar métricas</h3>
        <PieceMetricForm pieceId={p.id} today={today} />
      </section>
      <section className="border-t border-line py-3">
        <h3 className="mb-2 font-semibold">Mediciones</h3>
        {history.length === 0 ? <p className="text-sm text-muted">Sin mediciones todavía.</p> : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted"><tr><th className="py-1 font-semibold">Fecha</th><th className="py-1 text-right font-semibold">Impr.</th><th className="py-1 text-right font-semibold">Reac.</th><th className="py-1 text-right font-semibold">Coment.</th><th className="py-1 text-right font-semibold">Compart.</th></tr></thead>
            <tbody className="divide-y divide-line">
              {history.map((m, i) => (
                <tr key={`${m.measured_on}-${i}`}>
                  <td className="py-1.5">{formatShortDate(m.measured_on)}</td>
                  <td className="py-1.5 text-right">{formatNumber(m.impressions)}</td>
                  <td className="py-1.5 text-right">{formatNumber(m.reactions)}</td>
                  <td className="py-1.5 text-right">{formatNumber(m.comments)}</td>
                  <td className="py-1.5 text-right">{formatNumber(m.shares)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </SidePanel>
  );
}
