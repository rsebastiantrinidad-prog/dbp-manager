import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { CircleX, Plus, Upload, X } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getCommercialData } from "@/lib/db/leads";
import { getPinnedMetrics } from "@/lib/db/metrics";
import {
  STATUS_LABEL,
  attentionItems,
  filterLeads,
  funnel,
  leadName,
  leadsBySource,
  sortLeads,
  weekPeriod,
  weekPlanning,
  weeklyGoal,
  workedLeadIds,
  type CommercialAttentionItem,
  type LeadSummary,
} from "@/lib/commercial";
import { computeCommercialMetrics, metricByKey } from "@/lib/metrics";
import { formatMoney } from "@/lib/money";
import { formatShortDate } from "@/lib/format";
import { todayCordoba } from "@/lib/time";
import { PageHeader, EmptyState } from "../_components/page-header";
import { MetricCards } from "../_components/metric-cards";
import { ProgressBar } from "../_components/progress-bar";
import { StatusLight } from "../_components/status-light";
import { LeadPanel, NewLeadPanel } from "./_components/lead-panel";
import { asList, hrefWith, type Params } from "./_components/url";
import { AttentionList } from "../_components/attention-list";

export const metadata: Metadata = { title: "Comercial" };

const TABS = [
  { key: "resumen", label: "Resumen" },
  { key: "leads", label: "Leads" },
  { key: "planificacion", label: "Planificación" },
] as const;

type Tab = (typeof TABS)[number]["key"];


function Card({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      <h2 className="font-display mb-3 text-2xl font-bold tracking-wide">{title}</h2>
      {children}
    </section>
  );
}

export default async function ComercialPage({ searchParams }: PageProps<"/comercial">) {
  await connection();
  const params = (await searchParams) as Params;
  const tab: Tab = TABS.some((t) => t.key === params.tab) ? (params.tab as Tab) : "resumen";
  const today = todayCordoba();
  const [data, pinned, session] = await Promise.all([getCommercialData(today), getPinnedMetrics(), getSession()]);
  const isAdmin = session.status === "ok" && session.user.role === "admin";
  const { leads, catalogs, settings } = data;
  const stageLabel = (key: string) => catalogs.stages.find((s) => s.key === key)?.label ?? key;
  const originLabel = (key: string) => catalogs.origins.find((o) => o.key === key)?.label ?? key;
  const leadHref = (id: string) => hrefWith(params, { lead: id, nuevo: undefined });
  const closeHref = hrefWith(params, { lead: undefined, nuevo: undefined });
  const attention = attentionItems(leads, today, settings.stalledDays);

  return (
    <>
      <PageHeader title="Comercial">
        {isAdmin && (
          <Link href="/comercial/importar" className="press leaf inline-flex items-center gap-2 border border-line bg-surface px-4 py-2 font-semibold text-foreground hover:bg-surface-2">
            <Upload aria-hidden className="size-4" /> Importar de Scrappy
          </Link>
        )}
        <Link href={hrefWith(params, { nuevo: "1", lead: undefined })} className="press leaf inline-flex items-center gap-2 bg-primary px-4 py-2 font-semibold text-primary-fg">
          <Plus aria-hidden className="size-4" /> Nuevo lead
        </Link>
      </PageHeader>

      <nav aria-label="Solapas de Comercial" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={hrefWith({}, { tab: t.key === "resumen" ? undefined : t.key })}
            aria-current={tab === t.key ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold whitespace-nowrap ${tab === t.key ? "border-primary text-foreground" : "border-transparent text-muted hover:text-foreground"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {leads.length === 0 && tab !== "leads" ? (
        <EmptyState title="Todavía no hay leads">
          <p className="text-muted">Dalos de alta a mano con «Nuevo lead» o importalos desde Scrappy.</p>
        </EmptyState>
      ) : tab === "resumen" ? (
        <Resumen data={data} pinned={pinned} params={params} today={today} attention={attention} stageLabel={stageLabel} />
      ) : tab === "leads" ? (
        <LeadsTab leads={leads} params={params} catalogs={catalogs} today={today} stageLabel={stageLabel} originLabel={originLabel} leadHref={leadHref} />
      ) : (
        <Planificacion data={data} today={today} leadHref={leadHref} stageLabel={stageLabel} />
      )}

      {typeof params.lead === "string" && (
        <LeadPanel id={params.lead} isAdmin={isAdmin} closeHref={closeHref} today={today} stages={catalogs.stages} origins={catalogs.origins} industries={catalogs.industries} />
      )}
      {params.nuevo === "1" && <NewLeadPanel closeHref={closeHref} stages={catalogs.stages} origins={catalogs.origins} industries={catalogs.industries} />}
    </>
  );
}

function Resumen({
  data,
  pinned,
  params,
  today,
  attention,
  stageLabel,
}: {
  data: Awaited<ReturnType<typeof getCommercialData>>;
  pinned: Awaited<ReturnType<typeof getPinnedMetrics>>;
  params: Params;
  today: string;
  attention: CommercialAttentionItem[];
  stageLabel: (k: string) => string;
}) {
  const { leads, catalogs, settings } = data;
  const metrics = computeCommercialMetrics({ ...data, stages: catalogs.stages, reference: settings.reference, rateUsdArs: settings.rateUsdArs }, today);
  const modulePinned = pinned.filter((p) => metricByKey(p.metric_key)?.vertical === "comercial");
  const rows = funnel(leads, catalogs.stages, settings.reference, settings.rateUsdArs);
  const max = Math.max(1, ...rows.map((r) => r.count));
  const sources = leadsBySource(leads, catalogs.origins);
  const closed = leads.filter((l) => l.status === "won" || l.status === "lost");

  return (
    <div className="flex flex-col gap-6">
      <MetricCards pinned={modulePinned} values={metrics} today={today} thresholds={data.okr.thresholds} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <Card title="Embudo por etapa">
            <ul className="flex flex-col gap-2">
              {rows.map((r) => (
                <li key={r.stage.key} className="grid grid-cols-[9rem_1fr_7rem] items-center gap-3 text-sm">
                  <span className="font-semibold">{stageLabel(r.stage.key)}</span>
                  <span className="flex items-center gap-2">
                    <span className="h-3 rounded-full bg-primary" style={{ width: `${(r.count / max) * 100}%`, minWidth: r.count ? "0.5rem" : 0 }} aria-hidden />
                    <span className="font-semibold">{r.count}</span>
                  </span>
                  <span className="text-right text-muted">{r.cents ? formatMoney(r.cents, settings.reference, { decimals: false }) : "—"}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">
              Leads activos. Cerrados: {closed.filter((l) => l.status === "won").length} ganados y {closed.filter((l) => l.status === "lost").length} perdidos.
              {settings.rateUsdArs == null && " Los montos en dólares no se suman hasta cargar la cotización de referencia en Config."}
            </p>
          </Card>
          <Card title="Leads por origen">
            {sources.length === 0 ? (
              <p className="text-sm text-muted">Sin datos todavía.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted">
                  <tr>
                    <th className="py-1 font-semibold">Origen</th>
                    <th className="py-1 text-right font-semibold">Leads</th>
                    <th className="py-1 text-right font-semibold">Ganados</th>
                    <th className="py-1 text-right font-semibold">Conversión</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {sources.map((s) => (
                    <tr key={s.key}>
                      <td className="py-1.5">{s.label}</td>
                      <td className="py-1.5 text-right font-semibold">{s.leads}</td>
                      <td className="py-1.5 text-right">{s.won}</td>
                      <td className="py-1.5 text-right">{s.conversion == null ? "—" : `${Math.round(s.conversion)}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
        <Card title="Necesitan atención">
          <AttentionList items={attention.map((a) => ({ ...a, href: hrefWith(params, { lead: a.leadId, nuevo: undefined }) }))} />
        </Card>
      </div>
    </div>
  );
}

function LeadsTab({
  leads,
  params,
  catalogs,
  today,
  stageLabel,
  originLabel,
  leadHref,
}: {
  leads: LeadSummary[];
  params: Params;
  catalogs: Awaited<ReturnType<typeof getCommercialData>>["catalogs"];
  today: string;
  stageLabel: (k: string) => string;
  originLabel: (k: string) => string;
  leadHref: (id: string) => string;
}) {
  const filters = {
    stage: asList(params.stage),
    industry: asList(params.industry),
    origin: asList(params.origin),
    status: asList(params.status),
    q: typeof params.q === "string" ? params.q : undefined,
  };
  const shown = sortLeads(filterLeads(leads, filters));
  const groups = [
    { key: "stage", label: "Etapa", options: catalogs.stages.map((s) => ({ key: s.key, label: s.label })) },
    { key: "status", label: "Estado", options: Object.entries(STATUS_LABEL).map(([key, label]) => ({ key, label })) },
    { key: "origin", label: "Origen", options: catalogs.origins },
    { key: "industry", label: "Rubro", options: catalogs.industries },
  ] as const;
  const chips = groups.flatMap((g) =>
    asList(params[g.key]).map((value) => ({
      group: g.key,
      value,
      label: `${g.label}: ${g.options.find((o) => o.key === value)?.label ?? value}`,
    })),
  );

  return (
    <div className="flex flex-col gap-4">
      <form method="get" action="/comercial" className="card flex flex-wrap items-end gap-3 p-4">
        <input type="hidden" name="tab" value="leads" />
        <div className="flex min-w-48 flex-1 flex-col gap-1">
          <label htmlFor="q" className="text-xs font-semibold text-muted">
            Buscar
          </label>
          <input id="q" name="q" defaultValue={filters.q} placeholder="Empresa o contacto" className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm" />
        </div>
        {groups.map((g) => (
          <details key={g.key} className="relative">
            <summary className="cursor-pointer rounded-xl border border-line px-3 py-2 text-sm font-semibold">
              {g.label}
              {asList(params[g.key]).length ? ` (${asList(params[g.key]).length})` : ""}
            </summary>
            <fieldset className="absolute z-30 mt-1 flex max-h-72 min-w-48 flex-col gap-1 overflow-y-auto rounded-xl border border-line bg-surface p-3 shadow-lg">
              <legend className="sr-only">{g.label}</legend>
              {g.options.map((o) => (
                <label key={o.key} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name={g.key} value={o.key} defaultChecked={asList(params[g.key]).includes(o.key)} />
                  {o.label}
                </label>
              ))}
            </fieldset>
          </details>
        ))}
        <button type="submit" className="press leaf bg-primary px-4 py-2 text-sm font-semibold text-primary-fg">
          Filtrar
        </button>
      </form>

      {chips.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Filtros activos">
          {chips.map((c) => (
            <li key={`${c.group}-${c.value}`}>
              <Link
                href={hrefWith(params, { [c.group]: asList(params[c.group]).filter((v) => v !== c.value), lead: undefined })}
                className="press inline-flex items-center gap-1 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-ink"
                aria-label={`Quitar filtro ${c.label}`}
              >
                {c.label} <X aria-hidden className="size-3" />
              </Link>
            </li>
          ))}
          <li>
            <Link href="/comercial?tab=leads" className="text-xs font-semibold text-muted underline">
              Quitar todos
            </Link>
          </li>
        </ul>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[44rem] text-sm">
          <caption className="sr-only">Leads</caption>
          <thead className="border-b border-line text-left text-xs text-muted">
            <tr>
              <th className="px-4 py-2 font-semibold">Lead</th>
              <th className="px-4 py-2 font-semibold">Etapa</th>
              <th className="px-4 py-2 font-semibold">Estado</th>
              <th className="px-4 py-2 font-semibold">Origen</th>
              <th className="px-4 py-2 text-right font-semibold">Valor</th>
              <th className="px-4 py-2 font-semibold">Próxima acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-muted">
                  {leads.length === 0 ? "Todavía no hay leads." : "Ningún lead coincide con los filtros."}
                </td>
              </tr>
            )}
            {shown.map((l) => {
              const overdue = l.status === "active" && l.next_action_date != null && l.next_action_date < today;
              return (
                <tr key={l.id} className="hover:bg-tint">
                  <td className="px-4 py-2">
                    <Link href={leadHref(l.id)} className="font-semibold hover:underline">
                      {leadName(l)}
                    </Link>
                  </td>
                  <td className="px-4 py-2">{stageLabel(l.stage_key)}</td>
                  <td className="px-4 py-2">{STATUS_LABEL[l.status]}</td>
                  <td className="px-4 py-2">{originLabel(l.origin_key)}</td>
                  <td className="px-4 py-2 text-right">{l.value_amount != null && l.value_currency ? formatMoney(l.value_amount, l.value_currency, { decimals: false }) : "—"}</td>
                  <td className={`px-4 py-2 ${overdue ? "font-semibold text-bad" : ""}`}>
                    {overdue && <CircleX aria-hidden className="mr-1 inline size-3.5" />}
                    {l.next_action_date ? formatShortDate(l.next_action_date) : "—"}
                    {overdue && <span className="sr-only"> (vencido)</span>}
                    {l.next_action_text ? <span className="block text-xs font-normal text-muted">{l.next_action_text}</span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">
        {shown.length} de {leads.length} leads.
      </p>
    </div>
  );
}

const dayLabel = new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", timeZone: "UTC" });

function Planificacion({
  data,
  today,
  leadHref,
  stageLabel,
}: {
  data: Awaited<ReturnType<typeof getCommercialData>>;
  today: string;
  leadHref: (id: string) => string;
  stageLabel: (k: string) => string;
}) {
  const plan = weekPlanning(data.leads, today);
  const worked = workedLeadIds(data.interactions, weekPeriod(today)).size;
  const goal = weeklyGoal(worked, data.settings.weeklyGoal, today, data.okr.thresholds);
  const LeadItem = ({ l }: { l: LeadSummary }) => (
    <li className="rounded-xl bg-tint px-3 py-2 text-sm">
      <Link href={leadHref(l.id)} className="font-semibold hover:underline">
        {leadName(l)}
      </Link>
      <span className="block text-xs text-muted">
        {stageLabel(l.stage_key)}
        {l.next_action_text ? ` · ${l.next_action_text}` : ""}
      </span>
    </li>
  );

  return (
    <div className="flex flex-col gap-6">
      <Card title="Meta semanal de leads trabajados">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">
            <span className="font-display text-3xl font-bold">{goal.worked}</span> <span className="text-muted">de {goal.goal} esta semana</span>
          </p>
          <StatusLight light={goal.light} />
        </div>
        <div className="mt-3">
          <ProgressBar value={goal.progress} pace={goal.expected} light={goal.light} label="Avance de la meta semanal" />
        </div>
      </Card>

      {plan.overdue.length > 0 && (
        <Card title={`Vencidos (${plan.overdue.length})`} className="border-bad/40">
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {plan.overdue.map((l) => (
              <li key={l.id} className="rounded-xl bg-bad-soft px-3 py-2 text-sm">
                <Link href={leadHref(l.id)} className="font-semibold hover:underline">
                  {leadName(l)}
                </Link>
                <span className="block text-xs text-bad">
                  <CircleX aria-hidden className="mr-1 inline size-3" />
                  Vencía el {formatShortDate(l.next_action_date)}
                  {l.next_action_text ? ` · ${l.next_action_text}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
        {plan.days.map((d) => (
          <section key={d.date} className={`card p-3 ${d.date === today ? "outline-2 outline-primary" : ""} ${d.date < today ? "opacity-60" : ""}`}>
            <h3 className="mb-2 text-sm font-bold capitalize">
              {dayLabel.format(new Date(`${d.date}T12:00:00Z`))}
              {d.date === today && <span className="ml-1 text-xs font-semibold text-primary">· hoy</span>}
            </h3>
            {d.leads.length === 0 ? <p className="text-xs text-muted">{d.date < today ? "—" : "Sin acciones"}</p> : <ul className="flex flex-col gap-2">{d.leads.map((l) => <LeadItem key={l.id} l={l} />)}</ul>}
          </section>
        ))}
      </div>
    </div>
  );
}
