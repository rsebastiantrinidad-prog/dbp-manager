import { describe, expect, it } from "vitest";
import { buildDashView, type KeyResultRow, type ObjectiveRow } from "./dash";

const obj = (id: string, sort = 0): ObjectiveRow => ({ id, quarter: "2027-Q1", title: `Objetivo ${id}`, vertical: "comercial", description: null, sort });
const kr = (over: Partial<KeyResultRow>): KeyResultRow => ({
  id: "kr",
  objective_id: "o1",
  title: "KR",
  type: "numeric",
  unit: null,
  start_value: 0,
  target_value: 100,
  current_value: 0,
  is_done: 0,
  target_date: null,
  thresholds: null,
  last_updated_at: "2027-02-13T15:00:00Z",
  sort: 0,
  ...over,
});

// 14/02: ritmo esperado del Q1 = 50%.
const TODAY = "2027-02-14";

describe("buildDashView", () => {
  it("calcula avance y semáforo del objetivo como promedio de sus KR", () => {
    const view = buildDashView("2027-Q1", TODAY, [obj("o1")], [
      kr({ id: "a", current_value: 60 }),
      kr({ id: "b", current_value: 40, sort: 1 }),
    ]);
    expect(view.pace).toBeCloseTo(50, 5);
    expect(view.objectives[0].progress).toBe(50);
    expect(view.objectives[0].light).toBe("green");
    expect(view.objectives[0].keyResults.map((k) => k.id)).toEqual(["a", "b"]);
  });

  it("los KR en rojo entran en Necesitan atención", () => {
    const view = buildDashView("2027-Q1", TODAY, [obj("o1")], [kr({ id: "a", current_value: 10 })]);
    expect(view.objectives[0].keyResults[0].light).toBe("red");
    expect(view.attention).toEqual([{ kind: "kr_red", id: "a", title: "KR", detail: "Atrasado · Objetivo o1" }]);
  });

  it("marca KR manuales desactualizados solo en el Q en curso", () => {
    const stale = kr({ id: "a", current_value: 50, last_updated_at: "2027-01-02T12:00:00Z" });
    expect(buildDashView("2027-Q1", TODAY, [obj("o1")], [stale]).attention.map((a) => a.kind)).toEqual(["kr_stale"]);
    expect(buildDashView("2027-Q1", "2027-05-01", [obj("o1")], [stale]).objectives[0].keyResults[0].stale).toBe(false);
  });

  it("un sí/no cumplido no se marca desactualizado", () => {
    const done = kr({ id: "a", type: "yesno", start_value: null, target_value: null, current_value: null, is_done: 1, last_updated_at: null });
    const view = buildDashView("2027-Q1", TODAY, [obj("o1")], [done]);
    expect(view.objectives[0].keyResults[0]).toMatchObject({ is_done: true, light: "green", stale: false, progress: 100 });
  });

  it("respeta los umbrales propios del KR", () => {
    const own = kr({ id: "a", current_value: 45, thresholds: '{"yellow":2,"red":4}' });
    expect(buildDashView("2027-Q1", TODAY, [obj("o1")], [own]).objectives[0].keyResults[0].light).toBe("red");
  });

  it("un objetivo sin KR queda neutro", () => {
    const view = buildDashView("2027-Q1", TODAY, [obj("o2", 1), obj("o1", 0)], []);
    expect(view.objectives.map((o) => o.id)).toEqual(["o1", "o2"]);
    expect(view.objectives[0]).toMatchObject({ progress: null, light: "neutral" });
  });
});
