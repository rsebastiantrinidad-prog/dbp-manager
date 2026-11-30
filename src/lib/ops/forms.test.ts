import { describe, expect, it } from "vitest";
import { parseRisk, parseRiskStatus, parseSector } from "./forms";
import { parseChannelGoals, parsePieceMetric } from "@/lib/marketing/forms";

describe("parseRisk", () => {
  it("riesgo válido, con proyecto opcional", () => {
    expect(parseRisk({ title: " Atraso del cliente ", probability: "2", impact: "3", project_id: "p1" }, ["p1"])).toMatchObject({ ok: true, value: { title: "Atraso del cliente", probability: 2, impact: 3, project_id: "p1" } });
  });
  it("probabilidad e impacto de 1 a 3, proyecto conocido", () => {
    const r = parseRisk({ title: "X", probability: "4", impact: "0", project_id: "nope", review_date: "2026-02-30" }, ["p1"]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["impact", "probability", "project_id", "review_date"]);
  });
  it("cerrar pide motivo", () => {
    expect(parseRiskStatus({ status: "closed" }).ok).toBe(false);
    expect(parseRiskStatus({ status: "closed", reason: "Se resolvió" })).toEqual({ ok: true, value: { status: "closed", reason: "Se resolvió" } });
    expect(parseRiskStatus({ status: "mitigated" }).ok).toBe(true);
  });
  it("sector: vertical y meta opcionales", () => {
    expect(parseSector({ vertical: "operaciones", weekly_goal: "15" })).toEqual({ ok: true, value: { vertical: "operaciones", weekly_goal: 15 } });
    expect(parseSector({ vertical: "", weekly_goal: "" })).toEqual({ ok: true, value: { vertical: null, weekly_goal: null } });
    expect(parseSector({ vertical: "ventas", weekly_goal: "0" }).ok).toBe(false);
  });
});

describe("marketing", () => {
  it("métricas de una pieza", () => {
    expect(parsePieceMetric({ impressions: "1.250", reactions: "30", comments: "", shares: "2" }, "2026-12-02")).toEqual({
      ok: true,
      value: { measured_on: "2026-12-02", impressions: 1250, reactions: 30, comments: null, shares: 2 },
    });
    expect(parsePieceMetric({}, "2026-12-02").ok).toBe(false);
    expect(parsePieceMetric({ impressions: "mucho", measured_on: "2026-12-03" }, "2026-12-02").ok).toBe(false);
  });
  it("metas por canal", () => {
    expect(parseChannelGoals({ goal_LinkedIn: "2", goal_Web: "" }, ["LinkedIn", "Web"])).toEqual({ ok: true, value: { LinkedIn: 2, Web: 0 } });
    expect(parseChannelGoals({ goal_LinkedIn: "99" }, ["LinkedIn"]).ok).toBe(false);
  });
});
