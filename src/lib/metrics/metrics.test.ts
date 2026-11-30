import { describe, expect, it } from "vitest";
import { computeCommercialMetrics, metricByKey, metricLight, metricsReadFrom } from ".";
import { STAGES, lead } from "@/lib/commercial/fixtures";

const TODAY = "2026-12-02"; // miércoles, semana del 30/11

describe("computeCommercialMetrics", () => {
  const input = {
    leads: [
      lead({ id: "a", created_at: "2026-11-30T15:00:00Z", stage_key: "propuesta", value_amount: 100_00, value_currency: "ARS" as const }),
      lead({ id: "b", created_at: "2026-11-24T15:00:00Z", next_action_date: "2026-12-01" }),
      lead({ id: "c", created_at: "2026-11-25T15:00:00Z", status: "won", stage_key: "ganado" }),
    ],
    interactions: [
      { lead_id: "a", at: "2026-12-01T15:00:00Z", type: "meeting" as const },
      { lead_id: "a", at: "2026-12-02T15:00:00Z", type: "proposal" as const },
      { lead_id: "b", at: "2026-11-24T15:00:00Z", type: "meeting" as const },
      { lead_id: "c", at: "2026-10-10T15:00:00Z", type: "proposal" as const },
    ],
    history: [
      { lead_id: "a", from_stage: "contactado", to_stage: "reunion", at: "2026-12-01T15:00:00Z" },
      { lead_id: "a", from_stage: "reunion", to_stage: "propuesta", at: "2026-12-02T15:00:00Z" },
    ],
    stages: STAGES,
    reference: "ARS" as const,
    rateUsdArs: null,
  };
  const m = computeCommercialMetrics(input, TODAY);

  it("cuenta la semana y la anterior", () => {
    expect(m.leads_new_week).toEqual({ value: 1, previous: 2 });
    expect(m.leads_worked_week).toEqual({ value: 1, previous: 1 });
    expect(m.meetings_week).toEqual({ value: 1, previous: 1 });
  });
  it("cuenta propuestas del Q y conversión", () => {
    expect(m.proposals_quarter.value).toBe(2);
    expect(m.conversion_meeting_proposal).toMatchObject({ value: 100, note: "1 de 1" });
  });
  it("pipeline y vencidos", () => {
    expect(m.pipeline_weighted).toMatchObject({ value: 40_00, currency: "ARS" });
    expect(m.followups_overdue.value).toBe(1);
  });
});

describe("metricsReadFrom", () => {
  it("lee desde la semana anterior o el inicio del Q, lo que sea antes", () => {
    expect(metricsReadFrom(TODAY)).toBe("2026-10-01");
    expect(metricsReadFrom("2027-01-02")).toBe("2026-12-21");
  });
});

describe("metricLight", () => {
  const worked = metricByKey("leads_worked_week")!;
  const overdue = metricByKey("followups_overdue")!;
  it("sin meta es neutro", () => expect(metricLight(worked, 5, null, TODAY)).toBe("neutral"));
  it("más es mejor: contra el ritmo de la semana", () => {
    expect(metricLight(worked, 4, 10, TODAY)).toBe("green"); // 40% vs 42,9%
    expect(metricLight(worked, 1, 10, TODAY)).toBe("red");
  });
  it("menos es mejor: verde mientras no supere la meta", () => {
    expect(metricLight(overdue, 2, 2, TODAY)).toBe("green");
    expect(metricLight(overdue, 3, 2, TODAY)).toBe("red");
  });
});
