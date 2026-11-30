import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  isIsoDate,
  isoWeekNumber,
  quarterBounds,
  quarterLabel,
  quarterOf,
  shiftQuarter,
  todayCordoba,
  weekStart,
} from ".";

describe("todayCordoba", () => {
  it("usa la hora de Córdoba (UTC-3), no la UTC", () => {
    // 02:00 UTC del 1/12 todavía es 30/11 en Córdoba.
    expect(todayCordoba(new Date("2026-12-01T02:00:00Z"))).toBe("2026-11-30");
    expect(todayCordoba(new Date("2026-12-01T03:00:00Z"))).toBe("2026-12-01");
  });
});

describe("fechas", () => {
  it("valida fechas reales", () => {
    expect(isIsoDate("2027-02-28")).toBe(true);
    expect(isIsoDate("2027-02-29")).toBe(false);
    expect(isIsoDate("2027-2-1")).toBe(false);
  });
  it("suma y resta días", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(daysBetween("2026-11-30", "2026-12-14")).toBe(14);
    expect(daysBetween("2026-12-14", "2026-11-30")).toBe(-14);
  });
});

describe("Q calendario", () => {
  it("calcula el Q de una fecha", () => {
    expect(quarterOf("2026-11-30")).toBe("2026-Q4");
    expect(quarterOf("2027-01-01")).toBe("2027-Q1");
    expect(quarterOf("2027-06-30")).toBe("2027-Q2");
  });
  it("calcula sus límites", () => {
    expect(quarterBounds("2027-Q1")).toEqual({ start: "2027-01-01", end: "2027-03-31" });
    expect(quarterBounds("2028-Q1")).toEqual({ start: "2028-01-01", end: "2028-03-31" });
    expect(quarterBounds("2026-Q4")).toEqual({ start: "2026-10-01", end: "2026-12-31" });
  });
  it("se mueve entre Q", () => {
    expect(shiftQuarter("2026-Q4", 1)).toBe("2027-Q1");
    expect(shiftQuarter("2027-Q1", -1)).toBe("2026-Q4");
    expect(quarterLabel("2027-Q1")).toBe("Q1 2027");
  });
});

describe("semana", () => {
  it("empieza el lunes", () => {
    expect(weekStart("2026-11-30")).toBe("2026-11-30"); // lunes
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // domingo
    expect(weekStart("2027-01-01")).toBe("2026-12-28");
  });
  it("numera la semana ISO", () => {
    expect(isoWeekNumber("2026-11-30")).toBe(49);
    expect(isoWeekNumber("2027-01-01")).toBe(53);
  });
});
