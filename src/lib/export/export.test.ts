import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "./csv";
import { parseCsv } from "@/lib/import/csv";

describe("csvCell", () => {
  it("escapa comas, comillas y saltos de línea", () => {
    expect(csvCell('dice "hola", chau')).toBe('"dice ""hola"", chau"');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(12.5)).toBe("12.5");
  });
  it("neutraliza fórmulas en textos", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+54 351")).toBe("'+54 351");
    expect(csvCell(-5)).toBe("-5"); // los números no se tocan
  });
});

describe("toCsv", () => {
  it("se vuelve a leer igual con el lector de importación", () => {
    const rows = [{ a: "uno, dos", b: 'con "comillas"\ny salto' }, { a: null, b: 3 }];
    const back = parseCsv(toCsv(["a", "b"], rows));
    expect(back.rows).toEqual([
      { a: "uno, dos", b: 'con "comillas"\ny salto' },
      { a: "", b: "3" },
    ]);
  });
});
