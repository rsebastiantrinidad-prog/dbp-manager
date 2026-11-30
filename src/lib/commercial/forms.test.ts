import { describe, expect, it } from "vitest";
import { interactionInstant, parseInteraction, parseLead, parsePause, parseStageChange, parseTags } from "./forms";
import { STAGES } from "./fixtures";
import { dayOf } from ".";

const catalogs = {
  stages: STAGES,
  origins: [
    { key: "referido", label: "Referido" },
    { key: "scrappy", label: "Scrappy" },
  ],
  industries: [{ key: "agro", label: "Agro" }],
};

describe("parseLead", () => {
  it("alcanza con empresa y origen", () => {
    const r = parseLead({ company: " Agro SA ", origin_key: "referido" }, catalogs);
    expect(r).toMatchObject({ ok: true, value: { company: "Agro SA", contact_name: null, origin_key: "referido", tags: [], value_amount: null } });
  });
  it("pide empresa o contacto, y origen", () => {
    const r = parseLead({}, catalogs);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["company", "origin_key"]);
  });
  it("valida catálogos, mail, probabilidad y enlace", () => {
    const r = parseLead(
      { contact_name: "Ana", origin_key: "feria", industry_key: "minería", email: "ana@", probability: "120", maps_url: "http://x" },
      catalogs,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["email", "industry_key", "maps_url", "origin_key", "probability"]);
  });
  it("convierte el valor a centavos con su moneda", () => {
    const r = parseLead({ company: "X", origin_key: "scrappy", value_amount: "1.500.000", value_currency: "ARS" }, catalogs);
    expect(r.ok && [r.value.value_amount, r.value.value_currency]).toEqual([150_000_000, "ARS"]);
    const usd = parseLead({ company: "X", origin_key: "scrappy", value_amount: "1200", value_currency: "USD" }, catalogs);
    expect(usd.ok && usd.value.value_currency).toBe("USD");
  });
  it("limpia etiquetas", () => {
    expect(parseTags(" urgente, agro ,urgente,, ")).toEqual(["urgente", "agro"]);
  });
});

describe("parseInteraction", () => {
  it("por defecto es de hoy", () => {
    expect(parseInteraction({ type: "call" }, "2026-12-02")).toMatchObject({ ok: true, value: { date: "2026-12-02", type: "call" } });
  });
  it("no acepta fechas futuras ni tipos desconocidos", () => {
    const r = parseInteraction({ type: "fax", date: "2026-12-03" }, "2026-12-02");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["date", "type"]);
  });
  it("se guarda al mediodía de Córdoba, que sigue siendo el mismo día", () => {
    expect(dayOf(interactionInstant("2026-12-02"))).toBe("2026-12-02");
  });
});

describe("parseStageChange", () => {
  it("una etapa abierta deja el lead activo", () => {
    expect(parseStageChange({ stage_key: "reunion" }, STAGES)).toEqual({ ok: true, value: { stage_key: "reunion", status: "active", lost_reason: null } });
  });
  it("ganado cierra como ganado", () => {
    expect(parseStageChange({ stage_key: "ganado" }, STAGES)).toMatchObject({ ok: true, value: { status: "won" } });
  });
  it("perdido pide motivo", () => {
    expect(parseStageChange({ stage_key: "perdido" }, STAGES).ok).toBe(false);
    expect(parseStageChange({ stage_key: "perdido", lost_reason: "Sin presupuesto" }, STAGES)).toMatchObject({
      ok: true,
      value: { status: "lost", lost_reason: "Sin presupuesto" },
    });
  });
  it("rechaza etapas desconocidas", () => {
    expect(parseStageChange({ stage_key: "magia" }, STAGES).ok).toBe(false);
  });
});

describe("parsePause", () => {
  it("pausa hasta una fecha futura", () => {
    expect(parsePause({ paused_until: "2027-01-10" }, "2026-12-02")).toEqual({ ok: true, value: { status: "paused", paused_until: "2027-01-10" } });
    expect(parsePause({ paused_until: "2026-12-02" }, "2026-12-02").ok).toBe(false);
  });
  it("retoma", () => {
    expect(parsePause({ action: "resume" }, "2026-12-02")).toEqual({ ok: true, value: { status: "active", paused_until: null } });
  });
});
