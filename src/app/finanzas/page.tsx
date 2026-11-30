import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ChevronLeft, ChevronRight, CircleX, Plus } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getFinanceData, getTransaction, listMonthTransactions } from "@/lib/db/finance";
import { getPinnedMetrics } from "@/lib/db/metrics";
import {
  accountBalances,
  addMonths,
  capStatus,
  dueSoon,
  financeAttention,
  monthLabel,
  monthOf,
  monthlySeries,
  overdue,
  projection,
  totalCash,
  type Tx,
} from "@/lib/finance";
import { computeFinanceMetrics, metricByKey } from "@/lib/metrics";
import { formatMoney } from "@/lib/money";
import { formatShortDate } from "@/lib/format";
import { todayCordoba } from "@/lib/time";
import { PageHeader, EmptyState } from "../_components/page-header";
import { MetricCards } from "../_components/metric-cards";
import { ProgressBar } from "../_components/progress-bar";
import { StatusLight } from "../_components/status-light";
import { AttentionList } from "../_components/attention-list";
import { hrefWith, type Params } from "../comercial/_components/url";
import { SettleForm, TransactionForm, VoidForm } from "./_components/forms";
import { SidePanel } from "./_components/panel";

export const metadata: Metadata = { title: "Finanzas" };

const TABS = [
  { key: "resumen", label: "Resumen" },
  { key: "movimientos", label: "Movimientos" },
  { key: "cobros", label: "Cobros y pagos" },
] as const;
type Tab = (typeof TABS)[number]["key"];

/** Tarjetas del módulo si no se anclaron métricas de Finanzas. */
const MODULE_DEFAULT = ["invoiced_month", "collected_month", "expenses_month", "cash", "runway", "cap_used"];

const money = (cents: number) => formatMoney(cents, "ARS", { decimals: false });
const txMoney = (t: Tx) => formatMoney(t.amount, t.currency, { decimals: t.amount % 100 !== 0 });

function Card({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      <h2 className="font-display mb-3 text-2xl font-bold tracking-wide">{title}</h2>
      {children}
    </section>
  );
}

export default async function FinanzasPage({ searchParams }: PageProps<"/finanzas">) {
  await connection();
  const session = await getSession();
  if (session.status !== "ok" || session.user.role !== "admin") return <EmptyState title="Solo el administrador puede ver Finanzas" />;

  const params = (await searchParams) as Params;
  const tab: Tab = TABS.some((t) => t.key === params.tab) ? (params.tab as Tab) : "resumen";
  const today = todayCordoba();
  const [data, pinned] = await Promise.all([getFinanceData(today), getPinnedMetrics()]);
  const { catalogs, settings, commercial } = data;
  const categoryLabel = (t: Pick<Tx, "kind" | "category_key">) =>
    (t.kind === "income" ? catalogs.incomeCategories : catalogs.expenseCategories).find((c) => c.key === t.category_key)?.label ?? t.category_key;
  const accountName = (id: string) => data.accounts.find((a) => a.id === id)?.name ?? "—";
  const closeHref = hrefWith(params, { mov: undefined, nuevo: undefined }, "/finanzas");
  const movHref = (id: string) => hrefWith(params, { mov: id, nuevo: undefined }, "/finanzas");

  return (
    <>
      <PageHeader title="Finanzas">
        <Link href={hrefWith(params, { nuevo: "1", mov: undefined }, "/finanzas")} className="press leaf inline-flex items-center gap-2 bg-primary px-4 py-2 font-semibold text-primary-fg">
          <Plus aria-hidden className="size-4" /> Nuevo movimiento
        </Link>
      </PageHeader>
      <nav aria-label="Solapas de Finanzas" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key === "resumen" ? "/finanzas" : `/finanzas?tab=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold whitespace-nowrap ${tab === t.key ? "border-primary text-foreground" : "border-transparent text-muted hover:text-foreground"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "resumen" && <Resumen data={data} pinned={pinned} today={today} />}
      {tab === "movimientos" && <Movimientos params={params} categoryLabel={categoryLabel} accountName={accountName} movHref={movHref} data={data} />}
      {tab === "cobros" && <Cobros data={data} today={today} categoryLabel={categoryLabel} movHref={movHref} />}

      {params.nuevo === "1" && (
        <SidePanel title="Nuevo movimiento" closeHref={closeHref}>
          <TransactionForm
            accounts={data.accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency }))}
            incomeCategories={catalogs.incomeCategories}
            expenseCategories={catalogs.expenseCategories}
            today={today}
            referenceRate={commercial.rateUsdArs}
          />
        </SidePanel>
      )}
      {typeof params.mov === "string" && <MovementPanel id={params.mov} closeHref={closeHref} today={today} categoryLabel={categoryLabel} accountName={accountName} />}
      {settings.cap == null && tab === "resumen" && (
        <p className="mt-6 text-xs text-muted">
          Falta cargar el tope de monotributo en <Link href="/config#finanzas" className="underline">Config</Link>.
        </p>
      )}
    </>
  );
}

function Resumen({ data, pinned, today }: { data: Awaited<ReturnType<typeof getFinanceData>>; pinned: Awaited<ReturnType<typeof getPinnedMetrics>>; today: string }) {
  const { transactions: txs, settings, commercial } = data;
  const metrics = computeFinanceMetrics({ accounts: data.accounts, transactions: txs, rateUsdArs: commercial.rateUsdArs, cap: settings.cap, capThresholds: settings.capThresholds }, today);
  const modulePinned = pinned.filter((p) => metricByKey(p.metric_key)?.vertical === "finanzas");
  const cards = modulePinned.length ? modulePinned : MODULE_DEFAULT.map((metric_key, sort) => ({ metric_key, sort, target_value: null }));
  const series = monthlySeries(txs, today);
  const max = Math.max(1, ...series.flatMap((r) => [r.collected, r.expenses]));
  const cap = capStatus(txs, today, settings.cap, settings.capThresholds);
  const proj = projection(txs, data.recurrings, today, commercial.rateUsdArs);
  const attention = financeAttention(txs, today, cap, settings.capMonthsWarning).map((a) => ({
    ...a,
    key: `${a.kind}-${a.id}`,
    href: a.kind.startsWith("cap") ? undefined : `/finanzas?tab=cobros&mov=${a.id}`,
  }));
  const balances = accountBalances(data.accounts, txs);
  const cash = totalCash(balances, commercial.rateUsdArs);

  return (
    <div className="flex flex-col gap-6">
      <MetricCards pinned={cards} values={metrics} today={today} isAdmin />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <Card title="Ingresos y egresos">
            <div className="flex items-end gap-3" aria-hidden>
              {series.map((r) => (
                <div key={r.month} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex h-40 w-full items-end justify-center gap-1">
                    <div className="w-1/3 rounded-t-md bg-accent" style={{ height: `${(r.collected / max) * 100}%`, minHeight: r.collected ? 2 : 0 }} />
                    <div className="w-1/3 rounded-t-md bg-primary" style={{ height: `${(r.expenses / max) * 100}%`, minHeight: r.expenses ? 2 : 0 }} />
                  </div>
                  <span className="text-xs text-muted capitalize">{monthLabel(r.month)}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 flex gap-4 text-xs text-muted" aria-hidden>
              <span className="inline-flex items-center gap-1"><span className="size-3 rounded-sm bg-accent" /> Cobrado</span>
              <span className="inline-flex items-center gap-1"><span className="size-3 rounded-sm bg-primary" /> Egresos (con retiros)</span>
            </p>
            <table className="sr-only">
              <caption>Cobrado y egresos de los últimos 6 meses</caption>
              <thead><tr><th>Mes</th><th>Cobrado</th><th>Egresos</th></tr></thead>
              <tbody>{series.map((r) => <tr key={r.month}><td>{monthLabel(r.month)}</td><td>{money(r.collected)}</td><td>{money(r.expenses)}</td></tr>)}</tbody>
            </table>
          </Card>
          <Card title="Proyección a 3 meses">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr><th className="py-1 font-semibold">Mes</th><th className="py-1 text-right font-semibold">A cobrar</th><th className="py-1 text-right font-semibold">A pagar</th><th className="py-1 text-right font-semibold">Neto</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {proj.map((p) => (
                  <tr key={p.month}>
                    <td className="py-1.5 capitalize">{monthLabel(p.month)}</td>
                    <td className="py-1.5 text-right">{money(p.income)}</td>
                    <td className="py-1.5 text-right">{money(p.expense)}</td>
                    <td className={`py-1.5 text-right font-semibold ${p.net < 0 ? "text-bad" : ""}`}>{p.net < 0 ? "−" : ""}{money(Math.abs(p.net))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">Cobros y pagos pendientes por fecha esperada (los vencidos, en el mes actual) más los recurrentes. El pipeline de Comercial no entra: es potencial, sin fecha.</p>
          </Card>
          <Card title="Cuentas">
            <ul className="divide-y divide-line text-sm">
              {balances.map((b) => (
                <li key={b.account.id} className="flex justify-between py-1.5">
                  <span>{b.account.name}</span>
                  <span className={`font-semibold ${b.balance < 0 ? "text-bad" : ""}`}>{formatMoney(b.balance, b.account.currency, { decimals: false })}</span>
                </li>
              ))}
              <li className="flex justify-between py-1.5 font-bold">
                <span>Caja total (en pesos)</span>
                <span>{money(cash.cents)}</span>
              </li>
            </ul>
            {cash.missingRate && <p className="mt-2 text-xs text-warn">Sin cotización de referencia: los dólares no se suman a la caja.</p>}
          </Card>
        </div>
        <div className="flex flex-col gap-6">
          <Card title="Tope de monotributo">
            {cap.cap == null ? (
              <p className="text-sm text-muted">Cargá el tope de tu categoría en <Link href="/config#finanzas" className="underline">Config</Link>.</p>
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-sm">{money(cap.invoiced)} <span className="text-muted">de {money(cap.cap)}</span></p>
                  <StatusLight light={cap.light} label={cap.light === "green" ? "Lejos del tope" : cap.light === "yellow" ? "Cerca del tope" : "Muy cerca del tope"} />
                </div>
                <ProgressBar value={cap.pct == null ? null : Math.min(100, cap.pct)} light={cap.light} label="Tope de monotributo usado" />
                <p className="mt-2 text-xs text-muted">
                  Facturado de los últimos 12 meses.
                  {cap.monthsToCap != null && ` Al ritmo actual se llega al tope en ${cap.monthsToCap.toFixed(1).replace(".", ",")} meses.`} A confirmar con el contador cómo computa ARCA lo facturado.
                </p>
              </>
            )}
          </Card>
          <Card title="Necesitan atención">
            <AttentionList items={attention} />
          </Card>
        </div>
      </div>
    </div>
  );
}


async function Movimientos({
  params,
  data,
  categoryLabel,
  accountName,
  movHref,
}: {
  params: Params;
  data: Awaited<ReturnType<typeof getFinanceData>>;
  categoryLabel: (t: Pick<Tx, "kind" | "category_key">) => string;
  accountName: (id: string) => string;
  movHref: (id: string) => string;
}) {
  const current = monthOf(todayCordoba());
  const month = typeof params.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.mes) ? params.mes : current;
  const all = await listMonthTransactions(month);
  const f = {
    kind: typeof params.tipo === "string" ? params.tipo : "",
    category: typeof params.categoria === "string" ? params.categoria : "",
    account: typeof params.cuenta === "string" ? params.cuenta : "",
    status: typeof params.estado === "string" ? params.estado : "",
  };
  const shown = all.filter(
    (t) =>
      (!f.kind || t.kind === f.kind) &&
      (!f.category || t.category_key === f.category) &&
      (!f.account || t.account_id === f.account) &&
      (!f.status || (f.status === "voided" ? Boolean(t.voided_at) : !t.voided_at && t.status === f.status)),
  );
  const nav = (m: string) => hrefWith(params, { mes: m === current ? undefined : m, mov: undefined }, "/finanzas");
  const select = "rounded-xl border border-line bg-surface px-3 py-2 text-sm";
  const categories = [...data.catalogs.incomeCategories.map((c) => ({ ...c, key: c.key, label: `Ingreso · ${c.label}` })), ...data.catalogs.expenseCategories.map((c) => ({ ...c, label: `Egreso · ${c.label}` }))];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={nav(addMonths(month, -1))} className="press grid size-8 place-items-center rounded-full border border-line" aria-label={`Ver ${monthLabel(addMonths(month, -1))}`}>
          <ChevronLeft aria-hidden className="size-4" />
        </Link>
        <span className="min-w-24 rounded-full bg-surface-2 px-3 py-1 text-center text-sm font-semibold capitalize">{monthLabel(month)}</span>
        <Link href={nav(addMonths(month, 1))} className="press grid size-8 place-items-center rounded-full border border-line" aria-label={`Ver ${monthLabel(addMonths(month, 1))}`}>
          <ChevronRight aria-hidden className="size-4" />
        </Link>
      </div>
      <form method="get" action="/finanzas" className="card flex flex-wrap items-end gap-3 p-4">
        <input type="hidden" name="tab" value="movimientos" />
        {month !== current && <input type="hidden" name="mes" value={month} />}
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
          Tipo
          <select name="tipo" defaultValue={f.kind} className={select}>
            <option value="">Todos</option>
            <option value="income">Ingresos</option>
            <option value="expense">Egresos</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
          Categoría
          <select name="categoria" defaultValue={f.category} className={select}>
            <option value="">Todas</option>
            {categories.map((c, i) => <option key={`${c.key}-${i}`} value={c.key}>{c.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
          Cuenta
          <select name="cuenta" defaultValue={f.account} className={select}>
            <option value="">Todas</option>
            {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
          Estado
          <select name="estado" defaultValue={f.status} className={select}>
            <option value="">Todos</option>
            <option value="settled">Cobrados o pagados</option>
            <option value="pending">Pendientes</option>
            <option value="voided">Anulados</option>
          </select>
        </label>
        <button type="submit" className="press leaf bg-primary px-4 py-2 text-sm font-semibold text-primary-fg">Filtrar</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[44rem] text-sm">
          <caption className="sr-only">Movimientos de {monthLabel(month)}</caption>
          <thead className="border-b border-line text-left text-xs text-muted">
            <tr>
              <th className="px-4 py-2 font-semibold">Fecha</th>
              <th className="px-4 py-2 font-semibold">Movimiento</th>
              <th className="px-4 py-2 font-semibold">Categoría</th>
              <th className="px-4 py-2 font-semibold">Cuenta</th>
              <th className="px-4 py-2 text-right font-semibold">Monto</th>
              <th className="px-4 py-2 font-semibold">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">No hay movimientos{all.length ? " con esos filtros" : " en este mes"}.</td></tr>
            )}
            {shown.map((t) => (
              <tr key={t.id} className={`hover:bg-tint ${t.voided_at ? "text-muted line-through" : ""}`}>
                <td className="px-4 py-2 whitespace-nowrap">{formatShortDate(t.date)}</td>
                <td className="px-4 py-2">
                  <Link href={movHref(t.id)} className="font-semibold hover:underline">
                    {t.counterparty || t.description || (t.kind === "income" ? "Ingreso" : "Egreso")}
                  </Link>
                  {t.invoice_number && <span className="block text-xs text-muted">Factura {t.invoice_number}</span>}
                </td>
                <td className="px-4 py-2">{categoryLabel(t)}</td>
                <td className="px-4 py-2">{accountName(t.account_id)}</td>
                <td className={`px-4 py-2 text-right font-semibold ${t.kind === "income" ? "text-ok" : ""}`}>
                  {t.kind === "income" ? "+" : "−"}{txMoney(t)}
                </td>
                <td className="px-4 py-2">{t.voided_at ? "Anulado" : t.status === "pending" ? "Pendiente" : t.kind === "income" ? `Cobrado ${formatShortDate(t.settled_date)}` : `Pagado ${formatShortDate(t.settled_date)}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">Movimientos con fecha o con cobro/pago en el mes. Los anulados se ven tachados y no cuentan.</p>
    </div>
  );
}

function Cobros({
  data,
  today,
  categoryLabel,
  movHref,
}: {
  data: Awaited<ReturnType<typeof getFinanceData>>;
  today: string;
  categoryLabel: (t: Pick<Tx, "kind" | "category_key">) => string;
  movHref: (id: string) => string;
}) {
  const late = [...overdue(data.transactions, today, "income"), ...overdue(data.transactions, today, "expense")];
  const soon = dueSoon(data.transactions, today);
  const Row = ({ t, isLate }: { t: Tx; isLate: boolean }) => (
    <li className={`flex flex-wrap items-end justify-between gap-3 rounded-xl p-3 ${isLate ? "bg-bad-soft" : "bg-tint"}`}>
      <div>
        <Link href={movHref(t.id)} className="font-semibold hover:underline">
          {t.counterparty || t.description || categoryLabel(t)}
        </Link>
        <p className={`text-xs ${isLate ? "font-semibold text-bad" : "text-muted"}`}>
          {isLate && <CircleX aria-hidden className="mr-1 inline size-3" />}
          {t.kind === "income" ? "A cobrar" : "A pagar"} {txMoney(t)} · {t.expected_date ? `${isLate ? "vencía" : "vence"} el ${formatShortDate(t.expected_date)}` : "sin fecha esperada"} · {categoryLabel(t)}
        </p>
      </div>
      <SettleForm id={t.id} kind={t.kind} today={today} compact />
    </li>
  );
  return (
    <div className="flex flex-col gap-6">
      <Card title={`Vencidos (${late.length})`}>
        {late.length === 0 ? <p className="text-sm text-muted">No hay cobros ni pagos vencidos.</p> : <ul className="flex flex-col gap-3">{late.map((t) => <Row key={t.id} t={t} isLate />)}</ul>}
      </Card>
      <Card title={`Próximos 30 días (${soon.length})`}>
        {soon.length === 0 ? <p className="text-sm text-muted">Nada pendiente para los próximos 30 días.</p> : <ul className="flex flex-col gap-3">{soon.map((t) => <Row key={t.id} t={t} isLate={false} />)}</ul>}
      </Card>
    </div>
  );
}

async function MovementPanel({
  id,
  closeHref,
  today,
  categoryLabel,
  accountName,
}: {
  id: string;
  closeHref: string;
  today: string;
  categoryLabel: (t: Pick<Tx, "kind" | "category_key">) => string;
  accountName: (id: string) => string;
}) {
  const t = await getTransaction(id);
  if (!t) {
    return (
      <SidePanel title="Movimiento no encontrado" closeHref={closeHref}>
        <p className="text-sm text-muted">El movimiento no existe.</p>
      </SidePanel>
    );
  }
  const rows: [string, React.ReactNode][] = [
    ["Tipo", t.kind === "income" ? "Ingreso" : "Egreso"],
    ["Monto", `${txMoney(t)}${t.currency === "USD" ? ` · ${money(t.amount_ars)} (a ${t.rate})` : ""}`],
    ["Categoría", categoryLabel(t)],
    ["Cuenta", accountName(t.account_id)],
    [t.kind === "income" ? "Cliente" : "Proveedor", t.counterparty],
    ["Descripción", t.description],
    ["Fecha", formatShortDate(t.date)],
    ["Factura", t.invoice_number],
    ["Estado", t.voided_at ? `Anulado: ${t.void_reason}` : t.status === "pending" ? `Pendiente${t.expected_date ? `, esperado el ${formatShortDate(t.expected_date)}` : ""}` : `${t.kind === "income" ? "Cobrado" : "Pagado"} el ${formatShortDate(t.settled_date)}`],
    ["Origen", t.recurring_id ? `Recurrente (${t.recurring_period})` : "Carga manual"],
  ];
  return (
    <SidePanel title={t.counterparty || t.description || (t.kind === "income" ? "Ingreso" : "Egreso")} closeHref={closeHref}>
      <dl className="mb-4">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="grid grid-cols-[8rem_1fr] gap-2 py-1.5 text-sm">
            <dt className="text-muted">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {!t.voided_at && t.status === "pending" && (
        <section className="border-t border-line py-3">
          <h3 className="mb-2 font-semibold">{t.kind === "income" ? "Registrar el cobro" : "Registrar el pago"}</h3>
          <SettleForm id={t.id} kind={t.kind} today={today} />
        </section>
      )}
      {!t.voided_at && (
        <details className="border-t border-line py-3">
          <summary className="cursor-pointer font-semibold">Anular</summary>
          <p className="my-2 text-sm text-muted">Nada se borra: el movimiento queda en el historial con el motivo y deja de contar.</p>
          <VoidForm id={t.id} />
        </details>
      )}
    </SidePanel>
  );
}
