import { describe, expect, it } from "vitest";
import { formatNumber, formatShortDate } from ".";

describe("formatNumber", () => {
  it("usa formato argentino y la unidad", () => {
    expect(formatNumber(12000000, "$")).toBe("12.000.000 $");
    expect(formatNumber(1.5, "%")).toBe("1,5%");
    expect(formatNumber(null)).toBe("—");
  });
});

describe("formatShortDate", () => {
  it("muestra el día en Córdoba", () => {
    expect(formatShortDate("2027-02-13")).toBe("13 feb");
    expect(formatShortDate("2027-02-14T02:00:00Z")).toBe("13 feb");
  });
});
