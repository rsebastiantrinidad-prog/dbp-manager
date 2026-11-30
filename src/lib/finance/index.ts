/**
 * Reglas de Finanzas (funcional 14.4, spec corto en docs/spec-mvp2-finanzas.md).
 * Finanzas de gestión, no contable. Funciones puras: reciben filas y "hoy" en
 * Córdoba. Todo se suma en pesos con `amount_ars`; los anulados no cuentan.
 */
import { addDays, daysBetween, type IsoDate } from "@/lib/time";
import type { Currency } from "@/lib/money";
import type { Light } from "@/lib/okr";

export const OWNER_DRAWS = "retiros_dueno";
export const DEFAULT_CAP_THRESHOLDS = { yellow: 80, red: 95 };
export const DEFAULT_CAP_MONTHS_WARNING = 3;

export type TxKind = "income" | "expense";
export type TxStatus = "pending" | "settled";
/** Mes calendario, "AAAA-MM". */
export type Month = string;

export interface Tx {
  id: string;
  kind: TxKind;
  amount: number;
  currency: Currency;
  rate: number | null;
  amount_ars: number;
  category_key: string;
  account_id: string;
  counterparty: string | null;
  description: string | null;
  status: TxStatus;
  date: IsoDate;
  expected_date: IsoDate | null;
  settled_date: IsoDate | null;
  invoice_number: string | null;
  recurring_id: string | null;
  recurring_period: Month | null;
  voided_at: string | null;
}

export interface Account {
  id: string;
  name: string;
  currency: Currency;
  opening_balance: number;
  opening_date: IsoDate;
  sort: number;
}

export interface Recurring {
  id: string;
  kind: TxKind;
  amount: number;
  currency: Currency;
  category_key: string;
  account_id: string;
  counterparty: string | null;
  description: string;
  day_of_month: number;
  start_month: Month;
  end_month: Month | null;
}

export interface Period {
  start: IsoDate;
  end: IsoDate;
}

// ---------------------------------------------------------------------------
// Meses
// ---------------------------------------------------------------------------

export const monthOf = (date: IsoDate): Month => date.slice(0, 7);

export function addMonths(month: Month, n: number): Month {
  const [y, m] = month.split("-").map(Number);
  const index = y * 12 + (m - 1) + n;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export function monthBounds(month: Month): Period {
  const start = `${month}-01`;
  return { start, end: addDays(`${addMonths(month, 1)}-01`, -1) };
}

/** Los últimos `n` meses completos (sin el actual), del más viejo al más nuevo. */
export function lastCompleteMonths(today: IsoDate, n: number): Month[] {
  const current = monthOf(today);
  return Array.from({ length: n }, (_, i) => addMonths(current, i - n));
}

const MONTH_NAMES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const monthLabel = (month: Month) => `${MONTH_NAMES[Number(month.slice(5)) - 1]} ${month.slice(2, 4)}`;

const inPeriod = (d: IsoDate | null, p: Period) => d != null && d >= p.start && d <= p.end;
const live = (txs: Tx[]) => txs.filter((t) => !t.voided_at);
const sum = (txs: Tx[]) => txs.reduce((s, t) => s + t.amount_ars, 0);

/** Monto en pesos de un movimiento (centavos). */
export function txArs(amount: number, currency: Currency, rate: number | null): number | null {
  if (currency === "ARS") return amount;
  return rate && rate > 0 ? Math.round(amount * rate) : null;
}

// ---------------------------------------------------------------------------
// Totales del período
// ---------------------------------------------------------------------------

/** Ingresos con número de factura, por fecha de la factura. */
export const invoicedIn = (txs: Tx[], p: Period) => sum(live(txs).filter((t) => t.kind === "income" && t.invoice_number && inPeriod(t.date, p)));

/** Ingresos cobrados, por fecha de cobro. */
export const collectedIn = (txs: Tx[], p: Period) => sum(live(txs).filter((t) => t.kind === "income" && t.status === "settled" && inPeriod(t.settled_date, p)));

/** Egresos pagados, por fecha de pago. Con o sin retiros del dueño. */
export const expensesIn = (txs: Tx[], p: Period, includeDraws = true) =>
  sum(live(txs).filter((t) => t.kind === "expense" && t.status === "settled" && inPeriod(t.settled_date, p) && (includeDraws || t.category_key !== OWNER_DRAWS)));

export const ownerDrawsIn = (txs: Tx[], p: Period) =>
  sum(live(txs).filter((t) => t.kind === "expense" && t.status === "settled" && t.category_key === OWNER_DRAWS && inPeriod(t.settled_date, p)));

/** Resultado: cobrado menos egresos pagados, sin retiros del dueño. */
export const resultIn = (txs: Tx[], p: Period) => collectedIn(txs, p) - expensesIn(txs, p, false);

// ---------------------------------------------------------------------------
// Caja y runway
// ---------------------------------------------------------------------------

export interface AccountBalance {
  account: Account;
  /** En centavos de la moneda de la cuenta. */
  balance: number;
}

/** Saldo inicial más cobrados menos pagados desde la fecha del saldo inicial. */
export function accountBalances(accounts: Account[], txs: Tx[]): AccountBalance[] {
  return accounts.map((account) => {
    let balance = account.opening_balance;
    for (const t of live(txs)) {
      if (t.account_id !== account.id || t.status !== "settled" || !t.settled_date || t.settled_date < account.opening_date) continue;
      // Un movimiento va en la moneda de su cuenta (lo exige el formulario).
      balance += t.kind === "income" ? t.amount : -t.amount;
    }
    return { account, balance };
  });
}

/** Caja en pesos. Sin cotización, las cuentas en dólares no se suman y se avisa. */
export function totalCash(balances: AccountBalance[], rateUsdArs: number | null): { cents: number; missingRate: boolean } {
  let cents = 0;
  let missingRate = false;
  for (const b of balances) {
    const ars = txArs(b.balance, b.account.currency, rateUsdArs);
    if (ars == null) missingRate = missingRate || b.balance !== 0;
    else cents += ars;
  }
  return { cents, missingRate };
}

/** Promedio de egresos pagados de los últimos 3 meses completos, con retiros. */
export function avgMonthlySpend(txs: Tx[], today: IsoDate): number {
  const months = lastCompleteMonths(today, 3);
  return Math.round(months.reduce((s, m) => s + expensesIn(txs, monthBounds(m)), 0) / months.length);
}

/** Meses que alcanza la caja al gasto promedio. Sin gasto, no hay runway que medir. */
export function runway(cashCents: number, avgSpendCents: number): number | null {
  if (avgSpendCents <= 0) return null;
  return Math.max(0, cashCents / avgSpendCents);
}

// ---------------------------------------------------------------------------
// Cobros y pagos
// ---------------------------------------------------------------------------

/** Pendiente con fecha esperada anterior a hoy. */
export const isOverdue = (t: Tx, today: IsoDate) => !t.voided_at && t.status === "pending" && t.expected_date != null && t.expected_date < today;

export function overdue(txs: Tx[], today: IsoDate, kind: TxKind): Tx[] {
  return txs.filter((t) => t.kind === kind && isOverdue(t, today)).sort((a, b) => a.expected_date!.localeCompare(b.expected_date!));
}

/** Pendientes que vencen de hoy a `days` días (incluye los sin fecha esperada al final). */
export function dueSoon(txs: Tx[], today: IsoDate, days = 30): Tx[] {
  const limit = addDays(today, days);
  return live(txs)
    .filter((t) => t.status === "pending" && (t.expected_date == null || (t.expected_date >= today && t.expected_date <= limit)))
    .sort((a, b) => (a.expected_date ?? "9999").localeCompare(b.expected_date ?? "9999"));
}

// ---------------------------------------------------------------------------
// Tope de monotributo
// ---------------------------------------------------------------------------

export interface CapStatus {
  /** Facturado de los últimos 12 meses (centavos). */
  invoiced: number;
  cap: number | null;
  pct: number | null;
  light: Light;
  /** Meses hasta el tope al ritmo de los últimos 3 meses completos. */
  monthsToCap: number | null;
}

export function capStatus(txs: Tx[], today: IsoDate, cap: number | null, thresholds = DEFAULT_CAP_THRESHOLDS): CapStatus {
  const period = { start: addDays(today, -364), end: today };
  const invoiced = invoicedIn(txs, period);
  if (!cap || cap <= 0) return { invoiced, cap: null, pct: null, light: "neutral", monthsToCap: null };
  const pct = (invoiced / cap) * 100;
  const light: Light = pct < thresholds.yellow ? "green" : pct <= thresholds.red ? "yellow" : "red";
  const months = lastCompleteMonths(today, 3);
  const avg = months.reduce((s, m) => s + invoicedIn(txs, monthBounds(m)), 0) / months.length;
  const monthsToCap = invoiced >= cap ? 0 : avg > 0 ? (cap - invoiced) / avg : null;
  return { invoiced, cap, pct, light, monthsToCap };
}

// ---------------------------------------------------------------------------
// Series y proyección
// ---------------------------------------------------------------------------

export interface MonthRow {
  month: Month;
  collected: number;
  expenses: number;
}

/** Ingresos cobrados y egresos pagados de los últimos `n` meses, con el actual. */
export function monthlySeries(txs: Tx[], today: IsoDate, n = 6): MonthRow[] {
  const current = monthOf(today);
  return Array.from({ length: n }, (_, i) => {
    const month = addMonths(current, i - n + 1);
    const p = monthBounds(month);
    return { month, collected: collectedIn(txs, p), expenses: expensesIn(txs, p) };
  });
}

/** Meses en que una plantilla recurrente está vigente, entre `from` y `to`. */
export function recurringMonths(r: Recurring, from: Month, to: Month): Month[] {
  const out: Month[] = [];
  for (let m = r.start_month > from ? r.start_month : from; m <= to; m = addMonths(m, 1)) {
    if (r.end_month && m > r.end_month) break;
    out.push(m);
  }
  return out;
}

export interface ProjectionRow {
  month: Month;
  income: number;
  expense: number;
  net: number;
}

/**
 * Proyección a `n` meses (desde el actual): cobros y pagos pendientes por mes
 * esperado (los vencidos caen en el mes actual) más los recurrentes que
 * todavía no generaron su movimiento. Los recurrentes en dólares se pasan con
 * la cotización de referencia.
 */
export function projection(txs: Tx[], recurrings: Recurring[], today: IsoDate, rateUsdArs: number | null, n = 3): ProjectionRow[] {
  const current = monthOf(today);
  const months = Array.from({ length: n }, (_, i) => addMonths(current, i));
  const generated = new Set(txs.filter((t) => t.recurring_id).map((t) => `${t.recurring_id}|${t.recurring_period}`));
  return months.map((month) => {
    let income = 0;
    let expense = 0;
    for (const t of live(txs)) {
      if (t.status !== "pending") continue;
      const expectedMonth = t.expected_date && t.expected_date >= today ? monthOf(t.expected_date) : current;
      if (expectedMonth !== month) continue;
      if (t.kind === "income") income += t.amount_ars;
      else expense += t.amount_ars;
    }
    for (const r of recurrings) {
      if (!recurringMonths(r, month, month).length || generated.has(`${r.id}|${month}`)) continue;
      const ars = txArs(r.amount, r.currency, rateUsdArs) ?? 0;
      if (r.kind === "income") income += ars;
      else expense += ars;
    }
    return { month, income, expense, net: income - expense };
  });
}

/** Movimientos recurrentes a generar: meses vigentes hasta el actual (máximo 12 hacia atrás). */
export function recurringToGenerate(recurrings: Recurring[], existing: { recurring_id: string | null; recurring_period: string | null }[], today: IsoDate) {
  const current = monthOf(today);
  const done = new Set(existing.filter((e) => e.recurring_id).map((e) => `${e.recurring_id}|${e.recurring_period}`));
  const out: { recurring: Recurring; period: Month; date: IsoDate }[] = [];
  for (const r of recurrings) {
    for (const m of recurringMonths(r, addMonths(current, -11), current)) {
      if (!done.has(`${r.id}|${m}`)) out.push({ recurring: r, period: m, date: `${m}-${String(r.day_of_month).padStart(2, "0")}` });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Necesitan atención
// ---------------------------------------------------------------------------

export type FinanceAttentionKind = "collection_overdue" | "payment_overdue" | "cap_near" | "cap_months";

export interface FinanceAttentionItem {
  kind: FinanceAttentionKind;
  id: string;
  title: string;
  detail: string;
}

export function financeAttention(txs: Tx[], today: IsoDate, cap: CapStatus, monthsWarning = DEFAULT_CAP_MONTHS_WARNING): FinanceAttentionItem[] {
  const items: FinanceAttentionItem[] = [];
  for (const t of overdue(txs, today, "income")) {
    const late = daysBetween(t.expected_date!, today);
    items.push({ kind: "collection_overdue", id: t.id, title: t.counterparty || t.description || "Cobro", detail: `Cobro vencido hace ${late} día${late === 1 ? "" : "s"}` });
  }
  for (const t of overdue(txs, today, "expense")) {
    const late = daysBetween(t.expected_date!, today);
    items.push({ kind: "payment_overdue", id: t.id, title: t.counterparty || t.description || "Pago", detail: `Pago vencido hace ${late} día${late === 1 ? "" : "s"}` });
  }
  if (cap.pct != null && cap.light !== "green") {
    items.push({ kind: "cap_near", id: "cap", title: "Tope de monotributo", detail: `Usado el ${Math.round(cap.pct)}% en los últimos 12 meses` });
  }
  if (cap.monthsToCap != null && cap.monthsToCap < monthsWarning) {
    items.push({ kind: "cap_months", id: "cap-months", title: "Tope de monotributo", detail: `Al ritmo actual se llega al tope en ${cap.monthsToCap.toFixed(1).replace(".", ",")} meses` });
  }
  return items;
}
