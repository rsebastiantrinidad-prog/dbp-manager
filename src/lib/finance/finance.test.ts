import { describe, expect, it } from "vitest";
import {
  accountBalances,
  addMonths,
  avgMonthlySpend,
  capStatus,
  collectedIn,
  dueSoon,
  expensesIn,
  financeAttention,
  invoicedIn,
  lastCompleteMonths,
  monthBounds,
  monthlySeries,
  overdue,
  ownerDrawsIn,
  projection,
  recurringToGenerate,
  resultIn,
  runway,
  totalCash,
  txArs,
  type Account,
  type Recurring,
  type Tx,
} from ".";

const TODAY = "2026-12-10";
let n = 0;
const tx = (o: Partial<Tx>): Tx => ({
  id: `T${++n}`,
  kind: "income",
  amount: 100_00,
  currency: "ARS",
  rate: null,
  amount_ars: o.amount ?? 100_00,
  category_key: "consultoria",
  account_id: "banco",
  counterparty: null,
  description: null,
  status: "settled",
  date: "2026-12-01",
  expected_date: null,
  settled_date: "2026-12-01",
  invoice_number: null,
  recurring_id: null,
  recurring_period: null,
  voided_at: null,
  ...o,
});
const DEC = monthBounds("2026-12");

describe("meses", () => {
  it("suma meses y calcula límites", () => {
    expect(addMonths("2026-11", 2)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
    expect(monthBounds("2027-02")).toEqual({ start: "2027-02-01", end: "2027-02-28" });
    expect(lastCompleteMonths(TODAY, 3)).toEqual(["2026-09", "2026-10", "2026-11"]);
  });
  it("convierte a pesos solo con cotización", () => {
    expect(txArs(100_00, "USD", 1200)).toBe(120_000_00);
    expect(txArs(100_00, "USD", null)).toBeNull();
  });
});

describe("totales del período", () => {
  const txs = [
    tx({ amount: 1000_00, invoice_number: "C-1", date: "2026-12-02", status: "pending", settled_date: null }),
    tx({ amount: 500_00, invoice_number: "C-2", date: "2026-11-28", settled_date: "2026-12-03" }),
    tx({ kind: "expense", amount: 200_00, category_key: "herramientas", settled_date: "2026-12-04" }),
    tx({ kind: "expense", amount: 300_00, category_key: "retiros_dueno", settled_date: "2026-12-05" }),
    tx({ amount: 999_00, invoice_number: "C-3", date: "2026-12-06", voided_at: "x" }),
  ];
  it("facturado por fecha de factura; cobrado por fecha de cobro", () => {
    expect(invoicedIn(txs, DEC)).toBe(1000_00);
    expect(collectedIn(txs, DEC)).toBe(500_00);
  });
  it("egresos con y sin retiros; resultado sin retiros", () => {
    expect(expensesIn(txs, DEC)).toBe(500_00);
    expect(expensesIn(txs, DEC, false)).toBe(200_00);
    expect(ownerDrawsIn(txs, DEC)).toBe(300_00);
    expect(resultIn(txs, DEC)).toBe(300_00);
  });
});

describe("caja y runway", () => {
  const accounts: Account[] = [
    { id: "banco", name: "Banco", currency: "ARS", opening_balance: 1000_00, opening_date: "2026-12-01", sort: 1 },
    { id: "usd", name: "Dólares", currency: "USD", opening_balance: 10_00, opening_date: "2026-12-01", sort: 2 },
  ];
  const txs = [
    tx({ amount: 500_00, settled_date: "2026-12-02" }),
    tx({ kind: "expense", amount: 200_00, settled_date: "2026-12-03" }),
    tx({ amount: 999_00, settled_date: "2026-11-30" }), // antes del saldo inicial
    tx({ amount: 999_00, status: "pending", settled_date: null }),
    tx({ account_id: "usd", currency: "USD", rate: 1000, amount: 5_00, amount_ars: 5000_00, settled_date: "2026-12-02" }),
  ];
  it("saldo inicial más movimientos desde su fecha", () => {
    expect(accountBalances(accounts, txs).map((b) => b.balance)).toEqual([1300_00, 15_00]);
  });
  it("suma la caja en pesos con la cotización", () => {
    expect(totalCash(accountBalances(accounts, txs), 1000)).toEqual({ cents: 1300_00 + 15_000_00, missingRate: false });
    expect(totalCash(accountBalances(accounts, txs), null)).toEqual({ cents: 1300_00, missingRate: true });
  });
  it("gasto promedio de 3 meses completos y runway", () => {
    const spend = [
      tx({ kind: "expense", amount: 300_00, settled_date: "2026-09-10" }),
      tx({ kind: "expense", amount: 300_00, category_key: "retiros_dueno", settled_date: "2026-10-10" }),
      tx({ kind: "expense", amount: 300_00, settled_date: "2026-11-10" }),
      tx({ kind: "expense", amount: 900_00, settled_date: "2026-12-05" }), // mes actual: no cuenta
    ];
    expect(avgMonthlySpend(spend, TODAY)).toBe(300_00);
    expect(runway(1500_00, 300_00)).toBe(5);
    expect(runway(1500_00, 0)).toBeNull();
  });
});

describe("cobros y pagos", () => {
  const txs = [
    tx({ id: "v", status: "pending", settled_date: null, expected_date: "2026-12-01" }),
    tx({ id: "p", status: "pending", settled_date: null, expected_date: "2026-12-20" }),
    tx({ id: "lejos", status: "pending", settled_date: null, expected_date: "2027-02-20" }),
    tx({ id: "pago", kind: "expense", status: "pending", settled_date: null, expected_date: "2026-12-05" }),
    tx({ id: "anulado", status: "pending", settled_date: null, expected_date: "2026-12-01", voided_at: "x" }),
  ];
  it("vencidos por tipo, sin anulados", () => {
    expect(overdue(txs, TODAY, "income").map((t) => t.id)).toEqual(["v"]);
    expect(overdue(txs, TODAY, "expense").map((t) => t.id)).toEqual(["pago"]);
  });
  it("próximos 30 días", () => {
    expect(dueSoon(txs, TODAY).map((t) => t.id)).toEqual(["p"]);
  });
});

describe("tope de monotributo", () => {
  const facturas = (monthly: number) =>
    ["2026-09-15", "2026-10-15", "2026-11-15"].map((d) => tx({ invoice_number: "C", date: d, amount: monthly }));
  it("sin tope cargado queda neutro", () => {
    expect(capStatus(facturas(100_00), TODAY, null)).toMatchObject({ pct: null, light: "neutral" });
  });
  it("calcula porcentaje, semáforo y meses hasta el tope", () => {
    const s = capStatus(facturas(1000_00), TODAY, 4000_00);
    expect(s.pct).toBe(75);
    expect(s.light).toBe("green");
    expect(s.monthsToCap).toBe(1); // faltan 1000 a 1000 por mes
    expect(capStatus(facturas(1000_00), TODAY, 3300_00).light).toBe("yellow"); // 90,9 %
    expect(capStatus(facturas(1000_00), TODAY, 3000_00)).toMatchObject({ light: "red", monthsToCap: 0 }); // 100 %: rojo y sin margen
  });
  it("por encima del 95 % es rojo", () => {
    expect(capStatus(facturas(1000_00), TODAY, 3100_00).light).toBe("red");
  });
  it("entra en atención", () => {
    const items = financeAttention(facturas(1000_00), TODAY, capStatus(facturas(1000_00), TODAY, 3100_00));
    expect(items.map((i) => i.kind)).toEqual(["cap_near", "cap_months"]);
  });
});

describe("series y proyección", () => {
  it("6 meses de cobrado y egresos", () => {
    const rows = monthlySeries([tx({ amount: 100_00, settled_date: "2026-12-02" }), tx({ kind: "expense", amount: 40_00, settled_date: "2026-08-02" })], TODAY);
    expect(rows.map((r) => r.month)).toEqual(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(rows[5].collected).toBe(100_00);
    expect(rows[1].expenses).toBe(40_00);
  });
  const rec: Recurring = {
    id: "r1",
    kind: "expense",
    amount: 50_00,
    currency: "ARS",
    category_key: "impuestos",
    account_id: "banco",
    counterparty: null,
    description: "Monotributo",
    day_of_month: 20,
    start_month: "2026-11",
    end_month: null,
  };
  it("pendientes por mes esperado, vencidos al mes actual, y recurrentes sin generar", () => {
    const txs = [
      tx({ status: "pending", settled_date: null, expected_date: "2026-11-20", amount: 10_00 }), // vencido
      tx({ status: "pending", settled_date: null, expected_date: "2027-01-05", amount: 20_00 }),
      tx({ kind: "expense", status: "pending", settled_date: null, expected_date: "2026-12-20", amount: 50_00, recurring_id: "r1", recurring_period: "2026-12" }),
    ];
    expect(projection(txs, [rec], TODAY, null)).toEqual([
      { month: "2026-12", income: 10_00, expense: 50_00, net: -40_00 },
      { month: "2027-01", income: 20_00, expense: 50_00, net: -30_00 },
      { month: "2027-02", income: 0, expense: 50_00, net: -50_00 },
    ]);
  });
  it("genera los recurrentes que faltan hasta el mes actual", () => {
    const todo = recurringToGenerate([rec], [{ recurring_id: "r1", recurring_period: "2026-11" }], TODAY);
    expect(todo.map((t) => [t.period, t.date])).toEqual([["2026-12", "2026-12-20"]]);
    expect(recurringToGenerate([{ ...rec, end_month: "2026-11" }], [], TODAY).map((t) => t.period)).toEqual(["2026-11"]);
  });
});
