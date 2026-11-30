import { describe, expect, it } from "vitest";
import { formatMoney, toArs, toCents, toReference } from ".";

describe("toCents", () => {
  it.each([
    ["1234,56", 123456],
    ["1.234,56", 123456],
    ["1,234.56", 123456],
    ["1234.5", 123450],
    ["12.000.000", 1200000000],
    ["$ 500", 50000],
    ["-20", -2000],
  ])("%s → %i", (input, expected) => {
    expect(toCents(input)).toBe(expected);
  });
  it("rechaza lo que no es un monto", () => {
    expect(toCents("")).toBeNull();
    expect(toCents("abc")).toBeNull();
    expect(toCents("1,234,5")).toBeNull();
    expect(toCents(Number.NaN)).toBeNull();
  });
  it("redondea números a centavos", () => {
    expect(toCents(10.005)).toBe(1001);
  });
});

describe("conversión", () => {
  it("convierte dólares a pesos con la cotización", () => {
    expect(toArs({ cents: 10000, currency: "USD" }, 1200)).toBe(12000000);
    expect(toArs({ cents: 500, currency: "ARS" }, null)).toBe(500);
  });
  it("sin cotización no inventa un valor", () => {
    expect(toArs({ cents: 10000, currency: "USD" }, null)).toBeNull();
    expect(toReference({ cents: 10000, currency: "ARS" }, "USD", 0)).toBeNull();
  });
  it("convierte pesos a dólares si la referencia es dólares", () => {
    expect(toReference({ cents: 120000, currency: "ARS" }, "USD", 1200)).toBe(100);
  });
});

describe("formatMoney", () => {
  it("usa formato argentino", () => {
    expect(formatMoney(1200000000, "ARS")).toBe("$ 12.000.000");
    expect(formatMoney(123456, "USD")).toBe("US$ 1.234,56");
  });
});
