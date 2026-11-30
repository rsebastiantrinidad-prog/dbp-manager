import { describe, expect, it } from "vitest";
import { parseAccount, parseRecurring, parseSettle, parseTransaction, parseVoid } from "./forms";

const c = {
  incomeCategories: [{ key: "consultoria", label: "Consultoría" }],
  expenseCategories: [{ key: "herramientas", label: "Herramientas" }, { key: "retiros_dueno", label: "Retiros" }],
  accounts: [
    { id: "banco", currency: "ARS" as const },
    { id: "usd", currency: "USD" as const },
  ],
};
const TODAY = "2026-12-10";

describe("parseTransaction", () => {
  it("un ingreso cobrado hoy, con factura", () => {
    const r = parseTransaction({ kind: "income", amount: "1.500.000", category_key: "consultoria", account_id: "banco", invoice_number: "C-0001-00000012" }, c, TODAY, null);
    expect(r).toMatchObject({ ok: true, value: { amount: 1_500_000_00, amount_ars: 1_500_000_00, status: "settled", date: TODAY, settled_date: TODAY, invoice_number: "C-0001-00000012" } });
  });
  it("factura de un día y cobro de otro", () => {
    const r = parseTransaction({ kind: "income", amount: "100", category_key: "consultoria", account_id: "banco", date: "2026-11-30", settled_date: "2026-12-05" }, c, TODAY, null);
    expect(r.ok && [r.value.date, r.value.settled_date]).toEqual(["2026-11-30", "2026-12-05"]);
  });
  it("pendiente con fecha esperada", () => {
    const r = parseTransaction({ kind: "expense", amount: "100", category_key: "herramientas", account_id: "banco", status: "pending", expected_date: "2026-12-20", invoice_number: "X" }, c, TODAY, null);
    expect(r).toMatchObject({ ok: true, value: { status: "pending", settled_date: null, expected_date: "2026-12-20", invoice_number: null } });
  });
  it("en dólares usa la cotización de referencia o la cargada, y exige una", () => {
    expect(parseTransaction({ kind: "income", amount: "100", category_key: "consultoria", account_id: "usd" }, c, TODAY, 1200)).toMatchObject({ ok: true, value: { currency: "USD", rate: 1200, amount_ars: 120_000_00 } });
    expect(parseTransaction({ kind: "income", amount: "100", category_key: "consultoria", account_id: "usd", rate: "1.250" }, c, TODAY, 1200)).toMatchObject({ ok: true, value: { rate: 1250 } });
    expect(parseTransaction({ kind: "income", amount: "100", category_key: "consultoria", account_id: "usd" }, c, TODAY, null).ok).toBe(false);
  });
  it("la categoría tiene que ser del tipo y no se cobra en el futuro", () => {
    const r = parseTransaction({ kind: "income", amount: "0", category_key: "herramientas", account_id: "x", settled_date: "2026-12-11" }, c, TODAY, null);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["account_id", "amount", "category_key", "settled_date"]);
  });
});

describe("otros formularios", () => {
  it("marcar cobrado: hoy por defecto, nunca futuro", () => {
    expect(parseSettle({}, TODAY)).toEqual({ ok: true, value: { settled_date: TODAY } });
    expect(parseSettle({ settled_date: "2026-12-11" }, TODAY).ok).toBe(false);
  });
  it("anular pide motivo", () => {
    expect(parseVoid({ reason: " " }).ok).toBe(false);
    expect(parseVoid({ reason: "Cargado dos veces" })).toEqual({ ok: true, value: { reason: "Cargado dos veces" } });
  });
  it("cuenta con saldo inicial negativo", () => {
    expect(parseAccount({ name: "Tarjeta", currency: "ARS", opening_balance: "-1.000", opening_date: "2026-12-01" })).toMatchObject({ ok: true, value: { opening_balance: -1000_00 } });
  });
  it("recurrente: día 1 a 28 y fin posterior al inicio", () => {
    expect(parseRecurring({ kind: "expense", amount: "50000", category_key: "herramientas", account_id: "banco", description: "Software", day_of_month: "10", start_month: "2026-12" }, c)).toMatchObject({ ok: true, value: { currency: "ARS", day_of_month: 10 } });
    const r = parseRecurring({ kind: "expense", amount: "1", category_key: "herramientas", account_id: "banco", description: "X", day_of_month: "31", start_month: "2026-12", end_month: "2026-10" }, c);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["day_of_month", "end_month"]);
  });
});
