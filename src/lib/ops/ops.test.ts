import { describe, expect, it } from "vitest";
import { activeProjects, deliverables, isLate, nextMilestone, opsAttention, riskLevel, weeklyFocus, type Milestone, type Project, type Risk } from ".";

const TODAY = "2026-12-02"; // miércoles
const p = (o: Partial<Project>): Project => ({ id: "p", name: "P", url: null, vertical: "operaciones", kind: "client", status_type: "started", status_name: null, target_date: null, progress: 0, ...o });
const m = (o: Partial<Milestone>): Milestone => ({ id: "m", project_id: "p", name: "H", target_date: null, progress: 0, sort: 0, ...o });
const r = (o: Partial<Risk>): Risk => ({ id: "r", title: "R", description: null, project_id: null, probability: 1, impact: 1, status: "open", owner: null, mitigation: null, review_date: null, ...o });

describe("proyectos", () => {
  it("atrasado: pasó la fecha y no está completado", () => {
    expect(isLate(p({ target_date: "2026-12-01" }), TODAY)).toBe(true);
    expect(isLate(p({ target_date: "2026-12-01", status_type: "completed" }), TODAY)).toBe(false);
    expect(isLate(p({ target_date: null }), TODAY)).toBe(false);
  });
  it("próximo hito: el primero sin completar en orden", () => {
    expect(nextMilestone("p", [m({ id: "a", sort: 1, progress: 1 }), m({ id: "c", sort: 3 }), m({ id: "b", sort: 2 })])?.id).toBe("b");
  });
  it("en curso: atrasados primero", () => {
    const list = activeProjects([p({ id: "1", name: "B", target_date: "2027-01-01" }), p({ id: "2", name: "A", target_date: "2026-11-01" }), p({ id: "3", status_type: "backlog" })], [], TODAY);
    expect(list.map((x) => [x.id, x.late])).toEqual([["2", true], ["1", false]]);
  });
  it("entregables vencidos y próximos de proyectos activos", () => {
    const d = deliverables([p({ id: "p" }), p({ id: "q", status_type: "backlog" })], [m({ id: "v", target_date: "2026-11-30" }), m({ id: "s", target_date: "2026-12-10" }), m({ id: "lejos", target_date: "2027-02-01" }), m({ id: "hecho", target_date: "2026-11-01", progress: 1 }), m({ id: "otro", project_id: "q", target_date: "2026-11-01" })], TODAY);
    expect(d.overdue.map((x) => x.id)).toEqual(["v"]);
    expect(d.soon.map((x) => x.id)).toEqual(["s"]);
  });
});

describe("riesgos", () => {
  it.each([[1, 2, "low"], [1, 3, "medium"], [2, 2, "medium"], [2, 3, "high"], [3, 3, "high"]])("%i × %i es %s", (prob, imp, level) => {
    expect(riskLevel({ probability: prob, impact: imp })).toBe(level);
  });
});

describe("foco por sector", () => {
  it("bloques de la semana contra la meta", () => {
    const rows = [
      { foco_id: "dbp", pom_day: "2026-11-30", blocks: 3 },
      { foco_id: "dbp", pom_day: "2026-12-01", blocks: 2 },
      { foco_id: "dbp", pom_day: "2026-11-29", blocks: 9 }, // semana anterior
    ];
    const [s] = weeklyFocus([{ foco_id: "dbp", name: "DBP", vertical: "operaciones", weekly_goal: 10 }], rows, TODAY);
    expect(s).toMatchObject({ blocks: 5, progress: 50, light: "green" }); // esperado 42,9 %
    expect(weeklyFocus([{ foco_id: "x", name: "X", vertical: null, weekly_goal: null }], rows, TODAY)[0].light).toBe("neutral");
  });
});

describe("atención de Operaciones", () => {
  it("atrasados, sin clasificar, entregables vencidos y riesgos", () => {
    const items = opsAttention(
      [p({ id: "p", name: "Atrasado", target_date: "2026-11-30" }), p({ id: "s", name: "Suelto", vertical: null })],
      [m({ id: "v", project_id: "p", target_date: "2026-12-01" })],
      [r({ id: "alto", probability: 3, impact: 2 }), r({ id: "revisar", review_date: "2026-11-01" }), r({ id: "cerrado", probability: 3, impact: 3, status: "closed" })],
      TODAY,
    );
    expect(items.map((i) => [i.kind, i.id])).toEqual([
      ["project_late", "p"],
      ["project_unclassified", "s"],
      ["deliverable_overdue", "v"],
      ["risk_high", "alto"],
      ["risk_review", "revisar"],
    ]);
  });
});
