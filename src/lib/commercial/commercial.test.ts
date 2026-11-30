import { describe, expect, it } from "vitest";
import {
  attentionItems,
  funnel,
  isDueToResume,
  isFollowUpOverdue,
  isStalled,
  leadName,
  leadProbability,
  leadsBySource,
  stageConversion,
  weekPeriod,
  weekPlanning,
  weeklyGoal,
  weightedPipeline,
  workedLeadIds,
} from ".";
import { STAGES, lead } from "./fixtures";

// Lunes 30/11/2026.
const TODAY = "2026-12-02"; // miércoles

describe("estados de un lead", () => {
  it("nombre: empresa, contacto o los dos", () => {
    expect(leadName({ company: "Agro SA", contact_name: "Ana" })).toBe("Agro SA · Ana");
    expect(leadName({ company: null, contact_name: "Ana" })).toBe("Ana");
  });

  it("seguimiento vencido: activo con próxima acción anterior a hoy", () => {
    expect(isFollowUpOverdue(lead({ next_action_date: "2026-12-01" }), TODAY)).toBe(true);
    expect(isFollowUpOverdue(lead({ next_action_date: TODAY }), TODAY)).toBe(false);
    expect(isFollowUpOverdue(lead({ next_action_date: "2026-12-01", status: "paused", paused_until: "2027-01-01" }), TODAY)).toBe(false);
  });

  it("frenado: activo sin interacción hace más de 14 días", () => {
    expect(isStalled(lead({ last_interaction_at: "2026-11-18T15:00:00Z" }), TODAY)).toBe(false); // 14 días
    expect(isStalled(lead({ last_interaction_at: "2026-11-17T15:00:00Z" }), TODAY)).toBe(true);
    expect(isStalled(lead({ last_interaction_at: "2026-11-01T15:00:00Z", status: "won" }), TODAY)).toBe(false);
  });

  it("sin interacciones cuenta desde el alta", () => {
    expect(isStalled(lead({ created_at: "2026-11-30T15:00:00Z" }), TODAY)).toBe(false);
    expect(isStalled(lead({ created_at: "2026-10-01T15:00:00Z" }), TODAY)).toBe(true);
  });

  it("respeta los días configurados", () => {
    expect(isStalled(lead({ last_interaction_at: "2026-11-25T15:00:00Z" }), TODAY, 5)).toBe(true);
  });

  it("pausado para retomar", () => {
    expect(isDueToResume(lead({ status: "paused", paused_until: TODAY }), TODAY)).toBe(true);
    expect(isDueToResume(lead({ status: "paused", paused_until: "2026-12-10" }), TODAY)).toBe(false);
  });

  it("probabilidad: la propia pisa la de la etapa", () => {
    expect(leadProbability(lead({ stage_key: "reunion" }), STAGES)).toBe(25);
    expect(leadProbability(lead({ stage_key: "reunion", probability: 60 }), STAGES)).toBe(60);
  });
});

describe("lead trabajado", () => {
  it("cuenta leads con interacción en el período, en hora de Córdoba", () => {
    const week = weekPeriod(TODAY);
    expect(week).toEqual({ start: "2026-11-30", end: "2026-12-06" });
    const ids = workedLeadIds(
      [
        { lead_id: "a", at: "2026-11-30T12:00:00Z", type: "call" },
        { lead_id: "a", at: "2026-12-01T12:00:00Z", type: "email" },
        { lead_id: "b", at: "2026-11-30T02:00:00Z", type: "call" }, // domingo 29 en Córdoba
      ],
      week,
    );
    expect([...ids]).toEqual(["a"]);
  });
});

describe("pipeline ponderado", () => {
  const leads = [
    lead({ stage_key: "propuesta", value_amount: 100_000_00, value_currency: "ARS" }), // 40%
    lead({ stage_key: "reunion", value_amount: 1_000_00, value_currency: "USD" }), // 25%
    lead({ stage_key: "negociacion", value_amount: 50_000_00, value_currency: "ARS", status: "lost" }),
    lead({ stage_key: "reunion" }), // sin valor
  ];
  it("suma valor × probabilidad de los activos con valor", () => {
    // 40.000 + 1000 USD × 1200 × 25% = 40.000 + 300.000
    expect(weightedPipeline(leads, STAGES, "ARS", 1200)).toEqual({ cents: 340_000_00, currency: "ARS", missingRate: 0, leads: 2 });
  });
  it("sin cotización avisa cuántos no pudo convertir", () => {
    expect(weightedPipeline(leads, STAGES, "ARS", null)).toMatchObject({ cents: 40_000_00, missingRate: 1, leads: 1 });
  });
});

describe("embudo", () => {
  it("cuenta leads activos por etapa no terminal", () => {
    const rows = funnel(
      [lead({ stage_key: "prospecto" }), lead({ stage_key: "prospecto", value_amount: 1000, value_currency: "ARS" }), lead({ stage_key: "ganado", status: "won" })],
      STAGES,
      "ARS",
      null,
    );
    expect(rows.map((r) => [r.stage.key, r.count, r.cents])).toEqual([
      ["prospecto", 2, 1000],
      ["contactado", 0, 0],
      ["reunion", 0, 0],
      ["propuesta", 0, 0],
      ["negociacion", 0, 0],
    ]);
  });
});

describe("conversión entre etapas", () => {
  const period = { start: "2026-11-01", end: "2026-11-30" };
  const history = [
    { lead_id: "a", from_stage: "contactado", to_stage: "reunion", at: "2026-11-05T12:00:00Z" },
    { lead_id: "a", from_stage: "reunion", to_stage: "propuesta", at: "2026-11-10T12:00:00Z" },
    { lead_id: "b", from_stage: "contactado", to_stage: "reunion", at: "2026-11-06T12:00:00Z" },
    { lead_id: "b", from_stage: "reunion", to_stage: "perdido", at: "2026-11-12T12:00:00Z" },
    { lead_id: "c", from_stage: "contactado", to_stage: "reunion", at: "2026-10-20T12:00:00Z" }, // fuera
  ];
  it("de reunión a una etapa más avanzada, sin contar Perdido", () => {
    expect(stageConversion(history, STAGES, "reunion", period)).toEqual({ reached: 2, converted: 1, rate: 50 });
  });
  it("sin llegadas no hay tasa", () => {
    expect(stageConversion(history, STAGES, "negociacion", period).rate).toBeNull();
  });
});

describe("leads por origen", () => {
  it("cuenta y calcula conversión por origen", () => {
    const origins = [
      { key: "referido", label: "Referido" },
      { key: "scrappy", label: "Scrappy" },
      { key: "web", label: "Web" },
    ];
    const rows = leadsBySource(
      [lead({ origin_key: "scrappy" }), lead({ origin_key: "scrappy", status: "won" }), lead({ origin_key: "referido" })],
      origins,
    );
    expect(rows).toEqual([
      { key: "scrappy", label: "Scrappy", leads: 2, won: 1, conversion: 50 },
      { key: "referido", label: "Referido", leads: 1, won: 0, conversion: 0 },
    ]);
  });
});

describe("necesitan atención", () => {
  it("vencidos primero, después frenados y pausados para retomar", () => {
    const items = attentionItems(
      [
        lead({ id: "frenado", last_interaction_at: "2026-11-01T12:00:00Z" }),
        lead({ id: "vencido", next_action_date: "2026-11-30", next_action_text: "Llamar" }),
        lead({ id: "pausa", status: "paused", paused_until: "2026-12-01" }),
        lead({ id: "ok", next_action_date: "2026-12-05", last_interaction_at: "2026-12-01T12:00:00Z" }),
      ],
      TODAY,
    );
    expect(items.map((i) => [i.kind, i.leadId])).toEqual([
      ["followup_overdue", "vencido"],
      ["stalled", "frenado"],
      ["resume", "pausa"],
    ]);
    expect(items[0].detail).toBe("Seguimiento vencido hace 2 días · Llamar");
  });
});

describe("planificación de la semana", () => {
  it("vencidos arriba y próximas acciones por día", () => {
    const plan = weekPlanning(
      [
        lead({ id: "v", next_action_date: "2026-11-20" }),
        lead({ id: "hoy", next_action_date: TODAY }),
        lead({ id: "vie", next_action_date: "2026-12-04" }),
        lead({ id: "otra", next_action_date: "2026-12-20" }),
        lead({ id: "pausa", status: "paused", paused_until: "2026-12-20", next_action_date: "2026-12-03" }),
      ],
      TODAY,
    );
    expect(plan.overdue.map((l) => l.id)).toEqual(["v"]);
    expect(plan.days.map((d) => [d.date, d.leads.map((l) => l.id)])).toEqual([
      ["2026-11-30", []],
      ["2026-12-01", []],
      ["2026-12-02", ["hoy"]],
      ["2026-12-03", []],
      ["2026-12-04", ["vie"]],
      ["2026-12-05", []],
      ["2026-12-06", []],
    ]);
  });
});

describe("meta semanal", () => {
  it("compara el avance con los días transcurridos de la semana", () => {
    // Miércoles: 3/7 = 42,9% esperado.
    expect(weeklyGoal(4, 10, TODAY)).toMatchObject({ progress: 40, light: "green" });
    expect(weeklyGoal(2, 10, TODAY).light).toBe("yellow");
    expect(weeklyGoal(0, 10, TODAY).light).toBe("red");
    expect(weeklyGoal(12, 10, TODAY).progress).toBe(100);
  });
});

import { filterLeads, sortLeads } from ".";

describe("filtros de leads", () => {
  const leads = [
    lead({ id: "1", company: "Agrícola Núñez", stage_key: "reunion", origin_key: "scrappy", industry_key: "agro" }),
    lead({ id: "2", company: "Coaching Pro", stage_key: "prospecto", origin_key: "referido", industry_key: "coaching" }),
    lead({ id: "3", company: "Otra", stage_key: "reunion", origin_key: "referido", status: "won" }),
  ];
  it("combina grupos con y, valores con o", () => {
    expect(filterLeads(leads, { stage: ["reunion"], origin: ["referido", "scrappy"] }).map((l) => l.id)).toEqual(["1", "3"]);
    expect(filterLeads(leads, { stage: ["reunion"], status: ["active"] }).map((l) => l.id)).toEqual(["1"]);
  });
  it("busca sin tildes ni mayúsculas", () => {
    expect(filterLeads(leads, { q: "nunez" }).map((l) => l.id)).toEqual(["1"]);
  });
  it("ordena por próxima acción", () => {
    const sorted = sortLeads([
      lead({ id: "sin", created_at: "2026-11-01T00:00:00Z" }),
      lead({ id: "tarde", next_action_date: "2026-12-10" }),
      lead({ id: "pronto", next_action_date: "2026-12-03" }),
    ]);
    expect(sorted.map((l) => l.id)).toEqual(["pronto", "tarde", "sin"]);
  });
});
