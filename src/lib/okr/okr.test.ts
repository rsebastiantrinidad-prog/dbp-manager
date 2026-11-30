import { describe, expect, it } from "vitest";
import { expectedPace, isStale, krLight, krProgress, objectiveProgress, trafficLight, yesNoLight } from ".";

const numeric = (start: number, target: number, current: number) => ({
  type: "numeric" as const,
  start_value: start,
  target_value: target,
  current_value: current,
  is_done: false,
});

describe("krProgress", () => {
  it("calcula el avance numérico", () => {
    expect(krProgress(numeric(0, 60, 15))).toBe(25);
  });
  it("sirve para metas decrecientes", () => {
    expect(krProgress(numeric(4, 0, 1))).toBe(75);
    expect(krProgress(numeric(5, 1, 6))).toBe(0);
  });
  it("se limita entre 0 y 100", () => {
    expect(krProgress(numeric(0, 10, 20))).toBe(100);
    expect(krProgress(numeric(0, 10, -5))).toBe(0);
  });
  it("sí/no es 0 o 100", () => {
    expect(krProgress({ type: "yesno", start_value: null, target_value: null, current_value: null, is_done: true })).toBe(100);
    expect(krProgress({ type: "yesno", start_value: null, target_value: null, current_value: null, is_done: false })).toBe(0);
  });
  it("sin datos devuelve null", () => {
    expect(krProgress({ ...numeric(0, 10, 0), current_value: null })).toBeNull();
  });
});

describe("objectiveProgress", () => {
  it("es el promedio simple de sus KR", () => {
    expect(objectiveProgress([100, 50, 0])).toBe(50);
    expect(objectiveProgress([80, null])).toBe(80);
    expect(objectiveProgress([])).toBeNull();
  });
});

describe("expectedPace", () => {
  it("es días transcurridos / días totales del Q", () => {
    // Q1 2027 tiene 90 días; el 15/02 es el día 46.
    expect(expectedPace("2027-Q1", "2027-02-14")).toBeCloseTo(50, 5);
    expect(expectedPace("2027-Q1", "2026-12-31")).toBe(0);
    expect(expectedPace("2027-Q1", "2027-04-10")).toBe(100);
  });
});

describe("trafficLight", () => {
  it("usa la brecha contra el ritmo esperado", () => {
    expect(trafficLight(45, 50)).toBe("green"); // brecha 5
    expect(trafficLight(40, 50)).toBe("green"); // brecha 10
    expect(trafficLight(39, 50)).toBe("yellow");
    expect(trafficLight(25, 50)).toBe("yellow"); // brecha 25
    expect(trafficLight(24, 50)).toBe("red");
    expect(trafficLight(90, 50)).toBe("green"); // adelantado
    expect(trafficLight(null, 50)).toBe("neutral");
  });
  it("respeta umbrales propios", () => {
    expect(trafficLight(44, 50, { yellow: 5, red: 10 })).toBe("yellow");
  });
});

describe("yesNoLight", () => {
  it("cumplido es verde", () => expect(yesNoLight(true, "2027-01-01", "2027-03-01")).toBe("green"));
  it("vencido es rojo", () => expect(yesNoLight(false, "2027-03-01", "2027-03-02")).toBe("red"));
  it("con 14 días o menos es amarillo", () => expect(yesNoLight(false, "2027-03-31", "2027-03-17")).toBe("yellow"));
  it("con más de 14 días es neutro", () => expect(yesNoLight(false, "2027-03-31", "2027-03-16")).toBe("neutral"));
});

describe("krLight", () => {
  it("un sí/no sin fecha usa el fin del Q", () => {
    const kr = { type: "yesno" as const, start_value: null, target_value: null, current_value: null, is_done: false, target_date: null };
    expect(krLight(kr, "2027-Q1", "2027-03-20")).toBe("yellow");
  });
  it("un numérico compara contra el ritmo", () => {
    expect(krLight({ ...numeric(0, 100, 10), target_date: null }, "2027-Q1", "2027-02-14")).toBe("red");
  });
});

describe("isStale", () => {
  it("marca KR sin actualizar hace más de 7 días", () => {
    expect(isStale("2026-11-23T15:00:00Z", "2026-11-30")).toBe(false); // 7 días
    expect(isStale("2026-11-22T15:00:00Z", "2026-11-30")).toBe(true);
    expect(isStale(null, "2026-11-30")).toBe(true);
  });
  it("usa el día de Córdoba de la actualización", () => {
    // 02:00 UTC del 23/11 es el 22/11 en Córdoba → 8 días.
    expect(isStale("2026-11-23T02:00:00Z", "2026-11-30")).toBe(true);
  });
});
