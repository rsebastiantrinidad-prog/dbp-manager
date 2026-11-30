import { describe, expect, it } from "vitest";
import { avgInteractions, isLatePiece, isUnmeasured, latestMetrics, marketingAttention, pieceStatus, planCompliance, weeklyByChannel, type Piece } from ".";

const TODAY = "2026-12-02";
const piece = (o: Partial<Piece>): Piece => ({ id: "x", identifier: null, title: "Pieza", url: null, channel: "LinkedIn", format: "Post", pillar: null, state_type: "unstarted", planned_date: null, published_at: null, ...o });

describe("estado de una pieza", () => {
  it("traduce el tipo de estado de Linear", () => {
    expect(["backlog", "unstarted", "started", "completed", "canceled"].map((t) => pieceStatus({ state_type: t }))).toEqual(["idea", "planned", "production", "published", "canceled"]);
  });
  it("atrasada: planificada antes de hoy y sin publicar", () => {
    expect(isLatePiece(piece({ planned_date: "2026-12-01" }), TODAY)).toBe(true);
    expect(isLatePiece(piece({ planned_date: "2026-12-01", state_type: "completed", published_at: "2026-12-01T15:00:00Z" }), TODAY)).toBe(false);
    expect(isLatePiece(piece({ planned_date: "2026-12-02" }), TODAY)).toBe(false);
  });
});

describe("métricas de piezas", () => {
  const published = piece({ id: "a", state_type: "completed", published_at: "2026-11-20T15:00:00Z" });
  const metrics = [
    { piece_id: "a", measured_on: "2026-11-22", impressions: 100, reactions: 5, comments: 1, shares: 0 },
    { piece_id: "a", measured_on: "2026-11-28", impressions: 300, reactions: 10, comments: 2, shares: 1 },
  ];
  it("vale la última medición", () => {
    expect(latestMetrics(metrics).get("a")?.impressions).toBe(300);
  });
  it("sin medir: publicada hace más de 7 días sin métricas", () => {
    expect(isUnmeasured(published, new Map(), TODAY)).toBe(true);
    expect(isUnmeasured(published, latestMetrics(metrics), TODAY)).toBe(false);
  });
  it("promedio de interacciones de las medidas del período", () => {
    expect(avgInteractions([published, piece({ id: "b", state_type: "completed", published_at: "2026-11-21T15:00:00Z" })], latestMetrics(metrics), "2026-11-01", "2026-11-30")).toBe(13);
  });
  it("atención: atrasadas y sin medir", () => {
    expect(marketingAttention([published, piece({ id: "late", planned_date: "2026-11-30" })], new Map(), TODAY).map((i) => i.kind)).toEqual(["piece_unmeasured", "piece_late"]);
  });
});

describe("plan semanal por canal", () => {
  it("publicadas en la semana contra la meta", () => {
    const rows = weeklyByChannel(
      [piece({ id: "1", state_type: "completed", published_at: "2026-11-30T15:00:00Z" }), piece({ id: "2", channel: "Instagram", state_type: "completed", published_at: "2026-11-25T15:00:00Z" })],
      { LinkedIn: 2, Instagram: 3, Web: 0 },
      TODAY,
    );
    expect(rows.map((r) => [r.channel, r.published, r.light])).toEqual([["LinkedIn", 1, "green"], ["Instagram", 0, "red"], ["Web", 0, "neutral"]]);
    expect(planCompliance(rows)).toBe(20);
  });
});
