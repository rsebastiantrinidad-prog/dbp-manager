import { describe, expect, it } from "vitest";
import { isFreshWebhook, mapPiece, mapProject, planSync, rowHash, verifyLinearSignature, type LinearIssue, type LinearProject } from "./map";

const project = (o: Partial<LinearProject> = {}): LinearProject => ({
  id: "p1",
  name: "MUPREN APP",
  url: "https://linear.app/x/project/p1",
  targetDate: "2027-01-15",
  progress: 0.42,
  status: { name: "In Progress", type: "started" },
  labels: { nodes: [{ name: "Cliente" }, { name: "Operaciones" }] },
  projectMilestones: { nodes: [{ id: "m1", name: "H1", targetDate: null, progress: 1, sortOrder: 2 }] },
  ...o,
});

describe("mapProject", () => {
  it("toma vertical y tipo de las etiquetas", () => {
    const { project: p, milestones } = mapProject(project());
    expect(p).toMatchObject({ vertical: "operaciones", kind: "client", status_type: "started", target_date: "2027-01-15", progress: 0.42 });
    expect(milestones).toEqual([{ id: "m1", project_id: "p1", name: "H1", target_date: null, progress: 1, sort: 2 }]);
  });
  it("sin etiquetas queda sin clasificar; ignora DbP y Rox", () => {
    const { project: p } = mapProject(project({ labels: { nodes: [{ name: "DbP" }] } }));
    expect([p.vertical, p.kind]).toEqual([null, null]);
  });
});

const issue = (o: Partial<LinearIssue> = {}): LinearIssue => ({
  id: "i1",
  identifier: "PER-1",
  title: "Carrusel sobre procesos",
  url: null,
  dueDate: "2026-12-03",
  completedAt: null,
  state: { type: "unstarted" },
  labels: { nodes: [] },
  ...o,
});

describe("mapPiece", () => {
  it("canal, formato y pilar por grupo de etiqueta", () => {
    const p = mapPiece(issue({ labels: { nodes: [{ name: "LinkedIn", parent: { name: "Canal" } }, { name: "Carrusel", parent: { name: "Formato" } }, { name: "Procesos", parent: { name: "Pilar" } }] } }));
    expect([p.channel, p.format, p.pillar]).toEqual(["LinkedIn", "Carrusel", "Procesos"]);
  });
  it("sin grupos, reconoce canal y formato por nombre", () => {
    const p = mapPiece(issue({ labels: { nodes: [{ name: "instagram" }, { name: "Video" }, { name: "IA" }] } }));
    expect([p.channel, p.format, p.pillar]).toEqual(["Instagram", "Video", "IA"]);
  });
  it("Newsletter es canal y formato", () => {
    const p = mapPiece(issue({ labels: { nodes: [{ name: "Newsletter" }] } }));
    expect([p.channel, p.format]).toEqual(["Newsletter", "Newsletter"]);
  });
  it("publicada solo si está completada", () => {
    expect(mapPiece(issue({ state: { type: "completed" }, completedAt: "2026-12-02T15:00:00Z" })).published_at).toBe("2026-12-02T15:00:00Z");
    expect(mapPiece(issue({ state: { type: "canceled" }, completedAt: "2026-12-02T15:00:00Z" })).published_at).toBeNull();
  });
});

describe("planSync", () => {
  it("escribe solo lo nuevo o cambiado y marca lo que ya no viene", () => {
    const a = { id: "a", name: "A" };
    const b = { id: "b", name: "B" };
    const existing = [
      { id: "a", hash: rowHash(a), removed_at: null },
      { id: "b", hash: "viejo", removed_at: null },
      { id: "c", hash: "x", removed_at: null },
      { id: "d", hash: "x", removed_at: "2026-01-01" },
    ];
    const plan = planSync(existing, [a, b, { id: "e", name: "E" }]);
    expect(plan.upsert.map((r) => r.id)).toEqual(["b", "e"]);
    expect(plan.remove).toEqual(["c"]);
  });
  it("vuelve a escribir una fila que había desaparecido", () => {
    const a = { id: "a", name: "A" };
    expect(planSync([{ id: "a", hash: rowHash(a), removed_at: "x" }], [a]).upsert).toHaveLength(1);
  });
  it("el hash no depende del orden de las claves", () => {
    expect(rowHash({ a: 1, b: 2 })).toBe(rowHash({ b: 2, a: 1 }));
  });
});

describe("webhook", () => {
  it("verifica la firma HMAC", async () => {
    const body = '{"type":"Project"}';
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("secreto"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)))].map((b) => b.toString(16).padStart(2, "0")).join("");
    expect(await verifyLinearSignature(body, sig, "secreto")).toBe(true);
    expect(await verifyLinearSignature(body + " ", sig, "secreto")).toBe(false);
    expect(await verifyLinearSignature(body, sig, "otro")).toBe(false);
    expect(await verifyLinearSignature(body, null, "secreto")).toBe(false);
  });
  it("rechaza webhooks viejos", () => {
    expect(isFreshWebhook(1_000_000, 1_030_000)).toBe(true);
    expect(isFreshWebhook(1_000_000, 1_100_000)).toBe(false);
    expect(isFreshWebhook("1000000", 1_000_000)).toBe(false);
  });
});
