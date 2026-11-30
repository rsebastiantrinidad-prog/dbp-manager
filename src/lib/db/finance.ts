import "server-only";
import { getDb, nowIso } from ".";
import { changeLogStatements } from "./audit";
import { commercialSettings, financeSettings, settingsStatement, toSettingsMap, type CommercialSettings, type FinanceSettings } from "./settings";
import { ulid } from "@/lib/id";
import { addDays, type IsoDate } from "@/lib/time";
import type { CatalogOption } from "@/lib/commercial";
import { addMonths, monthOf, recurringToGenerate, txArs, type Account, type Recurring, type Tx } from "@/lib/finance";
import type { AccountInput, FinanceCatalogs, RecurringInput, TransactionInput } from "@/lib/finance/forms";

/**
 * Finanzas (spec corto en docs/spec-mvp2-finanzas.md). Solo admin: las
 * acciones lo exigen antes de llamar acá. Nada se borra: se anula con motivo.
 */

const TX_COLUMNS =
  "id, kind, amount, currency, rate, amount_ars, category_key, account_id, counterparty, description, status, date, expected_date, settled_date, invoice_number, recurring_id, recurring_period, voided_at";

type CatalogRow = { kind: string; key: string; label: string };

const catalogStatement = (db: D1Database) =>
  db.prepare("SELECT kind, key, label FROM catalog_items WHERE disabled_at IS NULL AND kind IN ('income_category', 'expense_category') ORDER BY sort, label");
const accountsStatement = (db: D1Database, includeDisabled = false) =>
  db.prepare(`SELECT id, name, currency, opening_balance, opening_date, sort, disabled_at FROM accounts ${includeDisabled ? "" : "WHERE disabled_at IS NULL"} ORDER BY sort, name`);
const recurringStatement = (db: D1Database) =>
  db.prepare("SELECT id, kind, amount, currency, category_key, account_id, counterparty, description, day_of_month, start_month, end_month FROM recurring_transactions WHERE disabled_at IS NULL ORDER BY description");

export interface FinanceData {
  accounts: Account[];
  transactions: Tx[];
  recurrings: Recurring[];
  catalogs: FinanceCatalogs & { accountsFull: Account[] };
  settings: FinanceSettings;
  commercial: CommercialSettings;
}

function toCatalogs(rows: CatalogRow[], accounts: Account[]): FinanceCatalogs & { accountsFull: Account[] } {
  const pick = (kind: string): CatalogOption[] => rows.filter((r) => r.kind === kind).map(({ key, label }) => ({ key, label }));
  return { incomeCategories: pick("income_category"), expenseCategories: pick("expense_category"), accounts, accountsFull: accounts };
}

/**
 * Genera los movimientos pendientes de los recurrentes vigentes que faltan
 * (hasta el mes actual). Es idempotente: el índice único (recurring_id,
 * recurring_period) evita duplicados aunque dos pedidos lleguen juntos.
 */
async function generateRecurring(db: D1Database, today: IsoDate, rateUsdArs: number | null) {
  const from = addMonths(monthOf(today), -11);
  const [rec, existing] = await db.batch([
    recurringStatement(db),
    db.prepare("SELECT recurring_id, recurring_period FROM transactions WHERE recurring_id IS NOT NULL AND recurring_period >= ?").bind(from),
  ]);
  const todo = recurringToGenerate(rec.results as unknown as Recurring[], existing.results as { recurring_id: string; recurring_period: string }[], today);
  const now = nowIso();
  const statements = todo.slice(0, 30).flatMap(({ recurring: r, period, date }) => {
    const ars = txArs(r.amount, r.currency, rateUsdArs);
    if (ars == null) return []; // un recurrente en dólares espera a que haya cotización
    return [
      db
        .prepare(
          `INSERT OR IGNORE INTO transactions (id, kind, amount, currency, rate, amount_ars, category_key, account_id, counterparty, description, status, date, expected_date,
             recurring_id, recurring_period, created_at, updated_at, created_by, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, 'owner', 'owner')`,
        )
        .bind(ulid(), r.kind, r.amount, r.currency, r.currency === "USD" ? rateUsdArs : null, ars, r.category_key, r.account_id, r.counterparty, r.description, date, date, r.id, period, now, now),
    ];
  });
  if (statements.length) await db.batch(statements);
}

/** Lo que leen Resumen, Cobros y pagos y el Dash. */
export async function getFinanceData(today: IsoDate): Promise<FinanceData> {
  const db = await getDb();
  const settingsRows = await settingsStatement(db).all<{ key: string; value: string }>();
  const map = toSettingsMap(settingsRows.results);
  const commercial = commercialSettings(map);
  await generateRecurring(db, today, commercial.rateUsdArs);
  const since = addDays(today, -400);
  const [accounts, txs, rec, catalogs] = await db.batch([
    accountsStatement(db),
    db
      .prepare(
        `SELECT ${TX_COLUMNS} FROM transactions WHERE voided_at IS NULL AND (status = 'pending' OR date >= ?1 OR settled_date >= ?1
           OR settled_date >= (SELECT min(opening_date) FROM accounts))`,
      )
      .bind(since),
    recurringStatement(db),
    catalogStatement(db),
  ]);
  const accs = accounts.results as unknown as Account[];
  return {
    accounts: accs,
    transactions: txs.results as unknown as Tx[],
    recurrings: rec.results as unknown as Recurring[],
    catalogs: toCatalogs(catalogs.results as unknown as CatalogRow[], accs),
    settings: financeSettings(map),
    commercial,
  };
}

export async function getFinanceCatalogs() {
  const db = await getDb();
  const [accounts, catalogs, settings] = await db.batch([accountsStatement(db), catalogStatement(db), settingsStatement(db)]);
  const accs = accounts.results as unknown as Account[];
  return {
    catalogs: toCatalogs(catalogs.results as unknown as CatalogRow[], accs),
    commercial: commercialSettings(toSettingsMap(settings.results as { key: string; value: string }[])),
  };
}

/** Movimientos de un mes (por fecha o fecha de cobro/pago), incluidos los anulados. */
export async function listMonthTransactions(month: string): Promise<Tx[]> {
  const db = await getDb();
  const start = `${month}-01`;
  const end = `${addMonths(month, 1)}-01`;
  const { results } = await db
    .prepare(`SELECT ${TX_COLUMNS} FROM transactions WHERE (date >= ?1 AND date < ?2) OR (settled_date >= ?1 AND settled_date < ?2) ORDER BY date DESC, created_at DESC`)
    .bind(start, end)
    .all<Tx>();
  return results;
}

export async function getTransaction(id: string) {
  const db = await getDb();
  return db.prepare(`SELECT ${TX_COLUMNS}, void_reason, created_at FROM transactions WHERE id = ?`).bind(id).first<Tx & { void_reason: string | null; created_at: string }>();
}

export async function createTransaction(input: TransactionInput, by: string): Promise<string> {
  const db = await getDb();
  const id = ulid();
  const now = nowIso();
  await db
    .prepare(
      `INSERT INTO transactions (id, kind, amount, currency, rate, amount_ars, category_key, account_id, counterparty, description, status, date,
         expected_date, settled_date, invoice_number, created_at, updated_at, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id, input.kind, input.amount, input.currency, input.rate, input.amount_ars, input.category_key, input.account_id, input.counterparty,
      input.description, input.status, input.date, input.expected_date, input.settled_date, input.invoice_number, now, now, by, by,
    )
    .run();
  return id;
}

/** Marca un pendiente como cobrado o pagado. */
export async function settleTransaction(id: string, settledDate: IsoDate, by: string): Promise<boolean> {
  const db = await getDb();
  const before = await getTransaction(id);
  if (!before || before.voided_at || before.status !== "pending") return false;
  const after = { status: "settled", settled_date: settledDate };
  await db.batch([
    db.prepare("UPDATE transactions SET status = 'settled', settled_date = ?, updated_at = ?, updated_by = ? WHERE id = ?").bind(settledDate, nowIso(), by, id),
    ...changeLogStatements(db, "transaction", id, before, after, ["status", "settled_date"], by),
  ]);
  return true;
}

/** Anula un movimiento con motivo. Queda en el historial y deja de contar. */
export async function voidTransaction(id: string, reason: string, by: string): Promise<boolean> {
  const db = await getDb();
  const before = await getTransaction(id);
  if (!before || before.voided_at) return false;
  const now = nowIso();
  await db.batch([
    db.prepare("UPDATE transactions SET voided_at = ?, void_reason = ?, updated_at = ?, updated_by = ? WHERE id = ?").bind(now, reason, now, by, id),
    ...changeLogStatements(db, "transaction", id, before, { voided_at: now }, ["voided_at"], by, reason),
  ]);
  return true;
}

// ---------------------------------------------------------------------------
// Config: cuentas y recurrentes
// ---------------------------------------------------------------------------

export async function listAccountsForConfig() {
  const db = await getDb();
  const [accounts, recurrings] = await db.batch([
    accountsStatement(db, true),
    db.prepare("SELECT id, kind, amount, currency, category_key, account_id, counterparty, description, day_of_month, start_month, end_month, disabled_at FROM recurring_transactions ORDER BY disabled_at IS NOT NULL, description"),
  ]);
  return {
    accounts: accounts.results as unknown as (Account & { disabled_at: string | null })[],
    recurrings: recurrings.results as unknown as (Recurring & { disabled_at: string | null })[],
  };
}

const ACCOUNT_FIELDS = ["name", "currency", "opening_balance", "opening_date", "sort"] as const;

export async function saveAccount(id: string | null, input: AccountInput, by: string): Promise<boolean> {
  const db = await getDb();
  const now = nowIso();
  if (!id) {
    const newId = ulid();
    await db.batch([
      db
        .prepare("INSERT INTO accounts (id, name, currency, opening_balance, opening_date, sort, created_at, updated_at, created_by, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(newId, input.name, input.currency, input.opening_balance, input.opening_date, input.sort, now, now, by, by),
      ...changeLogStatements(db, "account", newId, null, input, ACCOUNT_FIELDS, by),
    ]);
    return true;
  }
  const before = await db.prepare("SELECT name, currency, opening_balance, opening_date, sort FROM accounts WHERE id = ?").bind(id).first<AccountInput>();
  if (!before) return false;
  // La moneda no cambia si la cuenta ya tiene movimientos.
  if (before.currency !== input.currency) {
    const used = await db.prepare("SELECT 1 FROM transactions WHERE account_id = ? LIMIT 1").bind(id).first();
    if (used) return false;
  }
  await db.batch([
    db
      .prepare("UPDATE accounts SET name = ?, currency = ?, opening_balance = ?, opening_date = ?, sort = ?, updated_at = ?, updated_by = ? WHERE id = ?")
      .bind(input.name, input.currency, input.opening_balance, input.opening_date, input.sort, now, by, id),
    ...changeLogStatements(db, "account", id, before, input, ACCOUNT_FIELDS, by),
  ]);
  return true;
}

export async function setAccountDisabled(id: string, disabled: boolean, by: string) {
  const db = await getDb();
  const now = nowIso();
  await db.batch([
    db.prepare("UPDATE accounts SET disabled_at = ?, updated_at = ?, updated_by = ? WHERE id = ?").bind(disabled ? now : null, now, by, id),
    ...changeLogStatements(db, "account", id, { disabled_at: disabled ? null : "x" }, { disabled_at: disabled ? now : null }, ["disabled_at"], by),
  ]);
}

export async function createRecurring(input: RecurringInput & { currency: string }, by: string) {
  const db = await getDb();
  const id = ulid();
  const now = nowIso();
  await db.batch([
    db
      .prepare(
        `INSERT INTO recurring_transactions (id, kind, amount, currency, category_key, account_id, counterparty, description, day_of_month, start_month, end_month,
           created_at, updated_at, created_by, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, input.kind, input.amount, input.currency, input.category_key, input.account_id, input.counterparty, input.description, input.day_of_month, input.start_month, input.end_month, now, now, by, by),
    ...changeLogStatements(db, "recurring", id, null, input, ["kind", "amount", "category_key", "account_id", "description", "day_of_month", "start_month", "end_month"], by),
  ]);
}

export async function setRecurringDisabled(id: string, disabled: boolean, by: string) {
  const db = await getDb();
  const now = nowIso();
  await db.batch([
    db.prepare("UPDATE recurring_transactions SET disabled_at = ?, updated_at = ?, updated_by = ? WHERE id = ?").bind(disabled ? now : null, now, by, id),
    ...changeLogStatements(db, "recurring", id, { disabled_at: disabled ? null : "x" }, { disabled_at: disabled ? now : null }, ["disabled_at"], by),
  ]);
}
