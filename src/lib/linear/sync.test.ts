import { describe, expect, it } from "vitest";
import { fetchLinear } from "./sync";

const fakeFetch = (responses: unknown[]) => {
  const calls: { body: string; auth: string }[] = [];
  const f = (async (_url: string, init: RequestInit) => {
    calls.push({ body: String(init.body), auth: String((init.headers as Record<string, string>).authorization) });
    const body = JSON.parse(String(init.body)) as { query: string };
    const r = body.query.includes("teams") ? responses[0] : responses[1];
    return new Response(JSON.stringify(r));
  }) as unknown as typeof fetch;
  return { f, calls };
};

describe("fetchLinear", () => {
  it("lee proyectos, hitos y piezas con la clave", async () => {
    const { f, calls } = fakeFetch([
      {
        data: {
          teams: {
            nodes: [
              {
                projects: {
                  nodes: [
                    {
                      id: "p1", name: "PoM", url: null, targetDate: null, progress: 0.5,
                      status: { name: "In Progress", type: "started" },
                      labels: { nodes: [{ name: "Interno" }, { name: "Operaciones" }] },
                      projectMilestones: { nodes: [{ id: "m1", name: "1. Fundaciones", targetDate: null, progress: 1, sortOrder: 1 }] },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
      { data: { projects: { nodes: [{ issues: { nodes: [{ id: "i1", identifier: "PER-9", title: "Post", url: null, dueDate: "2026-12-03", completedAt: null, state: { type: "unstarted" }, labels: { nodes: [] } }] } }] } } },
    ]);
    const snap = await fetchLinear("lin_api_inventada", { team: "PER", contentProject: "Contenido", fetchImpl: f });
    expect(snap.projects.map((p) => [p.name, p.vertical, p.kind])).toEqual([["PoM", "operaciones", "internal"]]);
    expect(snap.milestones).toHaveLength(1);
    expect(snap.pieces[0]).toMatchObject({ identifier: "PER-9", planned_date: "2026-12-03" });
    expect(calls.every((c) => c.auth === "lin_api_inventada")).toBe(true);
  });
  it("sin el proyecto Contenido devuelve cero piezas", async () => {
    const { f } = fakeFetch([{ data: { teams: { nodes: [] } } }, { data: { projects: { nodes: [] } } }]);
    expect(await fetchLinear("k", { team: "PER", contentProject: "Contenido", fetchImpl: f })).toEqual({ projects: [], milestones: [], pieces: [] });
  });
  it("informa los errores de la API", async () => {
    const { f } = fakeFetch([{ errors: [{ message: "Authentication required" }] }, { data: { projects: { nodes: [] } } }]);
    await expect(fetchLinear("k", { team: "PER", contentProject: "Contenido", fetchImpl: f })).rejects.toThrow("Authentication required");
  });
});
