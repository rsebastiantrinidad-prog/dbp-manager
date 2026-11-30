import { describe, expect, it } from "vitest";
import { parseKeyResult, parseKrUpdate, parseNumber, parseObjective } from "./forms";

describe("parseNumber", () => {
  it("acepta formatos argentinos", () => {
    expect(parseNumber("12.000.000")).toBe(12000000);
    expect(parseNumber("1,5")).toBe(1.5);
    expect(parseNumber("40%")).toBe(40);
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("muchos")).toBeNull();
  });
});

describe("parseObjective", () => {
  it("limpia un objetivo válido", () => {
    const r = parseObjective({ title: "  Generar pipeline ", quarter: "2027-Q1", vertical: "comercial", description: "" });
    expect(r).toEqual({
      ok: true,
      value: { title: "Generar pipeline", quarter: "2027-Q1", vertical: "comercial", description: null, sort: 0 },
    });
  });
  it("devuelve errores por campo", () => {
    const r = parseObjective({ title: "", quarter: "2027-Q5", vertical: "ventas" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["quarter", "title", "vertical"]);
  });
});

describe("parseKeyResult", () => {
  it("un numérico necesita inicial y meta distintas", () => {
    expect(parseKeyResult({ title: "Leads", type: "numeric", start_value: "0", target_value: "60" }).ok).toBe(true);
    const r = parseKeyResult({ title: "Leads", type: "numeric", start_value: "5", target_value: "5" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.target_value).toBeDefined();
  });
  it("acepta metas decrecientes", () => {
    const r = parseKeyResult({ title: "Cobros vencidos", type: "numeric", start_value: "5", target_value: "0" });
    expect(r.ok && r.value.target_value).toBe(0);
  });
  it("un sí/no no guarda valores numéricos y valida su fecha", () => {
    const r = parseKeyResult({ title: "Lanzar newsletter", type: "yesno", start_value: "3", target_date: "2027-03-15" });
    expect(r).toMatchObject({ ok: true, value: { start_value: null, target_value: null, target_date: "2027-03-15" } });
    expect(parseKeyResult({ title: "X", type: "yesno", target_date: "2027-02-30" }).ok).toBe(false);
  });
  it("un automático elige una métrica conocida y necesita inicial y meta", () => {
    expect(parseKeyResult({ title: "X", type: "auto", metric_key: "magia", start_value: "0", target_value: "10" }, ["leads_new_week"]).ok).toBe(false);
    expect(parseKeyResult({ title: "Leads", type: "auto", metric_key: "leads_new_week", start_value: "0", target_value: "60" }, ["leads_new_week"])).toMatchObject({
      ok: true,
      value: { type: "auto", metric_key: "leads_new_week", start_value: 0, target_value: 60 },
    });
  });
});

describe("parseKrUpdate", () => {
  it("numérico pide un número", () => {
    expect(parseKrUpdate("numeric", { value: "15", note: " ok " })).toEqual({ ok: true, value: { value: 15, is_done: null, note: "ok" } });
    expect(parseKrUpdate("numeric", { value: "" }).ok).toBe(false);
  });
  it("sí/no marca cumplido", () => {
    expect(parseKrUpdate("yesno", { is_done: "1" })).toEqual({ ok: true, value: { value: null, is_done: true, note: null } });
    expect(parseKrUpdate("yesno", {})).toMatchObject({ ok: true, value: { is_done: false } });
  });
  it("automático no se actualiza a mano", () => {
    expect(parseKrUpdate("auto", { value: "3" }).ok).toBe(false);
  });
});
