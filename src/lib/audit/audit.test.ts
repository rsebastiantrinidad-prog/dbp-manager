import { describe, expect, it } from "vitest";
import { diffFields } from ".";

describe("diffFields", () => {
  it("devuelve solo los campos que cambiaron", () => {
    const before = { title: "A", target_value: 10, is_done: false };
    const after = { title: "A", target_value: 12, is_done: true };
    expect(diffFields(before, after, ["title", "target_value", "is_done"])).toEqual([
      { field: "target_value", old_value: "10", new_value: "12" },
      { field: "is_done", old_value: "0", new_value: "1" },
    ]);
  });
  it("en un alta registra los campos con valor", () => {
    expect(diffFields(null, { title: "Nuevo", unit: null }, ["title", "unit"])).toEqual([
      { field: "title", old_value: null, new_value: "Nuevo" },
    ]);
  });
  it("ignora los campos que no vienen en el después", () => {
    expect(diffFields({ title: "A", unit: "%" }, { title: "B" }, ["title", "unit"])).toHaveLength(1);
  });
});
