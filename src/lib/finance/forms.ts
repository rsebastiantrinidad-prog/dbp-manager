/** Validación de los formularios de Finanzas (funcional 14.5 y 14.6). Puras. */
import { isIsoDate, type IsoDate } from "@/lib/time";
import { isCurrency, toCents, type Currency } from "@/lib/money";
import { parseNumber, type Errors, type Fields, type Result } from "@/lib/okr/forms";
import type { CatalogOption } from "@/lib/commercial";
import { txArs, type Account, type TxKind, type TxStatus } from ".";

const text = (v: string | null | undefined) => (v ?? "").trim();
const optional = (v: string | null | undefined, max = 500) => text(v).slice(0, max) || null;

export interface FinanceCatalogs {
  incomeCategories: CatalogOption[];
  expenseCategories: CatalogOption[];
  accounts: Pick<Account, "id" | "currency">[];
}

export interface TransactionInput {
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
}

export const TRANSACTION_FIELDS = [
  "kind", "amount", "category_key", "account_id", "counterparty", "description", "status", "date",
  "expected_date", "settled_date", "invoice_number", "rate",
] as const;

/**
 * Alta de un movimiento. La moneda es la de la cuenta. En dólares se usa la
 * cotización cargada o, si no, la de referencia; sin ninguna no se puede
 * guardar (no hay cómo sumarlo en pesos).
 */
export function parseTransaction(f: Fields, c: FinanceCatalogs, today: IsoDate, referenceRate: number | null): Result<TransactionInput> {
  const errors: Errors = {};
  const kind = text(f.kind);
  if (kind !== "income" && kind !== "expense") errors.kind = "Elegí ingreso o egreso.";

  const amount = toCents(text(f.amount));
  if (amount == null || amount <= 0) errors.amount = "Monto inválido.";

  const account = c.accounts.find((a) => a.id === text(f.account_id));
  if (!account) errors.account_id = "Elegí la cuenta.";

  const categories = kind === "income" ? c.incomeCategories : c.expenseCategories;
  const category = text(f.category_key);
  if (!categories.some((o) => o.key === category)) errors.category_key = "Elegí la categoría.";

  const date = text(f.date) || today;
  if (!isIsoDate(date)) errors.date = "Fecha inválida.";

  const status = text(f.status) === "pending" ? "pending" : "settled";
  let settled: IsoDate | null = null;
  let expected: IsoDate | null = null;
  if (status === "settled") {
    settled = text(f.settled_date) || date;
    if (!isIsoDate(settled)) errors.settled_date = "Fecha inválida.";
    else if (settled > today) errors.settled_date = kind === "income" ? "No se puede cobrar en el futuro." : "No se puede pagar en el futuro.";
  } else {
    expected = text(f.expected_date) || null;
    if (expected && !isIsoDate(expected)) errors.expected_date = "Fecha inválida.";
  }

  const invoice = kind === "income" ? optional(f.invoice_number, 40) : null;

  const currency: Currency = account?.currency ?? "ARS";
  let rate: number | null = null;
  if (currency === "USD") {
    rate = text(f.rate) ? parseNumber(f.rate) : referenceRate;
    if (rate == null || rate <= 0) errors.rate = "Cargá la cotización (o la de referencia en Config).";
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  const ars = txArs(amount!, currency, rate)!;
  return {
    ok: true,
    value: {
      kind: kind as TxKind,
      amount: amount!,
      currency,
      rate,
      amount_ars: ars,
      category_key: category,
      account_id: account!.id,
      counterparty: optional(f.counterparty, 200),
      description: optional(f.description),
      status,
      date,
      expected_date: expected,
      settled_date: settled,
      invoice_number: invoice,
    },
  };
}

/** Marcar como cobrado o pagado. */
export function parseSettle(f: Fields, today: IsoDate): Result<{ settled_date: IsoDate }> {
  const d = text(f.settled_date) || today;
  if (!isIsoDate(d)) return { ok: false, errors: { settled_date: "Fecha inválida." } };
  if (d > today) return { ok: false, errors: { settled_date: "No puede ser una fecha futura." } };
  return { ok: true, value: { settled_date: d } };
}

export function parseVoid(f: Fields): Result<{ reason: string }> {
  const reason = optional(f.reason);
  return reason ? { ok: true, value: { reason } } : { ok: false, errors: { reason: "Contá por qué se anula." } };
}

export interface AccountInput {
  name: string;
  currency: Currency;
  opening_balance: number;
  opening_date: IsoDate;
  sort: number;
}

export function parseAccount(f: Fields): Result<AccountInput> {
  const errors: Errors = {};
  const name = optional(f.name, 80);
  if (!name) errors.name = "Poné un nombre.";
  const currency = text(f.currency);
  if (!isCurrency(currency)) errors.currency = "Elegí la moneda.";
  const balance = text(f.opening_balance) ? toCents(text(f.opening_balance)) : 0;
  if (balance == null) errors.opening_balance = "Monto inválido.";
  const date = text(f.opening_date);
  if (!isIsoDate(date)) errors.opening_date = "Elegí la fecha del saldo.";
  const sort = text(f.sort) ? Number.parseInt(text(f.sort), 10) : 0;
  if (Number.isNaN(sort)) errors.sort = "El orden es un número.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { name: name!, currency: currency as Currency, opening_balance: balance!, opening_date: date, sort } };
}

export interface RecurringInput {
  kind: TxKind;
  amount: number;
  category_key: string;
  account_id: string;
  counterparty: string | null;
  description: string;
  day_of_month: number;
  start_month: string;
  end_month: string | null;
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function parseRecurring(f: Fields, c: FinanceCatalogs): Result<RecurringInput & { currency: Currency }> {
  const errors: Errors = {};
  const kind = text(f.kind);
  if (kind !== "income" && kind !== "expense") errors.kind = "Elegí ingreso o egreso.";
  const amount = toCents(text(f.amount));
  if (amount == null || amount <= 0) errors.amount = "Monto inválido.";
  const account = c.accounts.find((a) => a.id === text(f.account_id));
  if (!account) errors.account_id = "Elegí la cuenta.";
  const categories = kind === "income" ? c.incomeCategories : c.expenseCategories;
  const category = text(f.category_key);
  if (!categories.some((o) => o.key === category)) errors.category_key = "Elegí la categoría.";
  const description = optional(f.description);
  if (!description) errors.description = "Describí el movimiento (por ejemplo, Monotributo).";
  const day = Number.parseInt(text(f.day_of_month), 10);
  if (!(day >= 1 && day <= 28)) errors.day_of_month = "Entre 1 y 28.";
  const start = text(f.start_month);
  if (!MONTH_RE.test(start)) errors.start_month = "Elegí el mes de inicio.";
  const end = optional(f.end_month);
  if (end && !MONTH_RE.test(end)) errors.end_month = "Mes inválido.";
  else if (end && end < start) errors.end_month = "Tiene que ser posterior al inicio.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      kind: kind as TxKind,
      amount: amount!,
      currency: account!.currency,
      category_key: category,
      account_id: account!.id,
      counterparty: optional(f.counterparty, 200),
      description: description!,
      day_of_month: day,
      start_month: start,
      end_month: end,
    },
  };
}
