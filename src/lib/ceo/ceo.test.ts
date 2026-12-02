import { describe, expect, it } from "vitest";
import { cashSeries, coverage, focusWeeks, funnelFlow, positionIn, publishedWeeks, timeline, verticalHealth, winRate } from ".";
import { STAGES } from "@/lib/commercial/fixtures";
import type { Tx } from "@/lib/finance";

const TODAY = "2026-12-02";
const tx = (o: Partial<Tx>): Tx => ({
  id: Math.random().toString(36), kind: "income", amount: 100_00, currency: "ARS", rate: null, amount_ars: o.amount ?? 100_00,
  category_key: "consultoria", account_id: "a", counterparty: null, description: null, status: "settled", date: "2026-10-01",
  expected_date: null, settled_date: "2026-10-01", invoice_number: null, recurring_id: null, recurring_period: null, voided_at: null, ...o,
});

describe("cashSeries", () => {
  it("saldo al cierre de cada mes, desde el saldo inicial", () => {
    const accounts = [{ id: "a", name: "Banco", currency: "ARS" as const, opening_balance: 1000_00, opening_date: "2026-10-01", sort: 1 }];
    const s = cashSeries(accounts, [tx({ amount: 500_00, settled_date: "2026-10-15" }), tx({ kind: "expense", amount: 200_00, settled_date: "2026-11-10" }), tx({ amount: 50_00, settled_date: "2026-12-03" })], null, TODAY, 4);
    expect(s).toEqual([
      { month: "2026-09", cents: 0 },
      { month: "2026-10", cents: 1500_00 },
      { month: "2026-11", cents: 1300_00 },
      { month: "2026-12", cents: 1300_00 }, // el cobro del 3/12 todavía no pasó
    ]);
  });
});

describe("coverage", () => {
  it("confirmado más ponderado contra el gasto de 3 meses", () => {
    const c = coverage([tx({ status: "pending", settled_date: null, expected_date: "2026-12-20", amount: 300_00 }), tx({ status: "pending", settled_date: null, expected_date: "2027-06-01", amount: 999_00 })], 100_00, 150_00, TODAY);
    expect(c).toEqual({ target: 300_00, confirmed: 300_00, weighted: 150_00, pct: 150, months: 3 });
  });
  it("sin gastos no hay porcentaje", () => {
    expect(coverage([], 0, 0, TODAY).pct).toBeNull();
  });
});

describe("embudo", () => {
  const h = (lead: string, to: string, at: string, from: string | null = null) => ({ lead_id: lead, from_stage: from, to_stage: to, at: `${at}T15:00:00Z` });
  const history = [
    h("a", "reunion", "2026-10-01"), h("a", "propuesta", "2026-10-10"), h("a", "ganado", "2026-11-01"),
    h("b", "reunion", "2026-10-05"), h("b", "perdido", "2026-11-05"),
    h("c", "propuesta", "2026-11-10"), h("c", "perdido", "2026-11-20"),
    h("d", "ganado", "2026-05-01"), // fuera de la ventana
  ];
  it("tasa de cierre de los últimos 90 días", () => {
    expect(winRate(history, STAGES, TODAY)).toEqual({ won: 1, lost: 2, rate: (1 / 3) * 100, days: 90 });
  });
  it("flujo por etapa: llegadas y conversión", () => {
    const f = funnelFlow(history, STAGES, TODAY);
    expect(f.find((s) => s.key === "reunion")).toEqual({ key: "reunion", label: "Reunión", reached: 2, conversion: 50 });
    expect(f.find((s) => s.key === "propuesta")).toMatchObject({ reached: 2, conversion: 50 });
    expect(f.find((s) => s.key === "prospecto")).toMatchObject({ reached: 0, conversion: null });
  });
});

describe("semanas", () => {
  it("bloques de foco por semana, con la actual", () => {
    const w = focusWeeks([{ foco_id: "x", pom_day: "2026-11-30", blocks: 3 }, { foco_id: "y", pom_day: "2026-12-01", blocks: 2 }, { foco_id: "x", pom_day: "2026-11-25", blocks: 4 }], TODAY, 3);
    expect(w).toEqual([{ week: "2026-11-16", value: 0 }, { week: "2026-11-23", value: 4 }, { week: "2026-11-30", value: 5 }]);
  });
  it("piezas publicadas por semana", () => {
    const p = { id: "1", identifier: null, title: "x", url: null, channel: "LinkedIn", format: null, pillar: null, state_type: "completed", planned_date: null, published_at: "2026-11-24T15:00:00Z" };
    expect(publishedWeeks([p], TODAY, 2)).toEqual([{ week: "2026-11-23", value: 1 }, { week: "2026-11-30", value: 0 }]);
  });
});

describe("línea de tiempo", () => {
  it("proyectos en curso con hitos, atrasados primero", () => {
    const proj = (id: string, target: string | null) => ({ id, name: id, url: null, vertical: null, kind: null, status_type: "started", status_name: null, target_date: target, progress: 0.5 });
    const t = timeline([proj("a", "2027-01-20"), proj("b", "2026-11-30")], [{ id: "m", project_id: "a", name: "H1", target_date: "2026-11-28", progress: 0, sort: 1 }], TODAY);
    expect(t.start).toBe("2026-11-16");
    expect(t.rows.map((r) => [r.id, r.late])).toEqual([["b", true], ["a", false]]);
    expect(t.rows[1].milestones[0]).toMatchObject({ late: true, done: false });
    expect(positionIn("2026-11-16", t.start, t.end)).toBe(0);
    expect(positionIn("2026-11-01", t.start, t.end)).toBeNull();
  });
  it("salud por vertical", () => {
    expect([verticalHealth(0, 0), verticalHealth(2, 0), verticalHealth(1, 1), verticalHealth(3, 0)]).toEqual(["good", "watch", "act", "act"]);
  });
});
