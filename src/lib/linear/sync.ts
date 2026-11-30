/**
 * Reconciliación con Linear (spec MVP-3). Sin dependencias de Next: la usan
 * las acciones, el webhook y el Cron Trigger de worker.ts. Lee de Linear con
 * dos consultas GraphQL y escribe en D1 solo lo que cambió.
 */
import { mapPiece, mapProject, planSync, type LinearIssue, type LinearProject, type MilestoneRow, type PieceRow, type ProjectRow } from "./map";

export const LINEAR_API = "https://api.linear.app/graphql";

const PROJECTS_QUERY = `query Projects($team: String!) {
  teams(filter: { key: { eq: $team } }) {
    nodes {
      projects(first: 100) {
        nodes {
          id name url targetDate progress
          status { name type }
          labels { nodes { name } }
          projectMilestones(first: 50) { nodes { id name targetDate progress sortOrder } }
        }
      }
    }
  }
}`;

const CONTENT_QUERY = `query Content($name: String!) {
  projects(filter: { name: { eq: $name } }, first: 1) {
    nodes {
      issues(first: 250) {
        nodes {
          id identifier title url dueDate completedAt
          state { type }
          labels { nodes { name parent { name } } }
        }
      }
    }
  }
}`;

async function gql<T>(apiKey: string, query: string, variables: Record<string, unknown>, fetchImpl: typeof fetch): Promise<T> {
  const res = await fetchImpl(LINEAR_API, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: apiKey },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`Linear respondió ${res.status}`);
  const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (json.errors?.length) throw new Error(`Linear: ${json.errors[0].message}`);
  if (!json.data) throw new Error("Linear no devolvió datos");
  return json.data;
}

export interface LinearSnapshot {
  projects: ProjectRow[];
  milestones: MilestoneRow[];
  pieces: PieceRow[];
}

export async function fetchLinear(apiKey: string, opts: { team: string; contentProject: string; fetchImpl?: typeof fetch }): Promise<LinearSnapshot> {
  const f = opts.fetchImpl ?? fetch;
  const [p, c] = await Promise.all([
    gql<{ teams: { nodes: { projects: { nodes: LinearProject[] } }[] } }>(apiKey, PROJECTS_QUERY, { team: opts.team }, f),
    gql<{ projects: { nodes: { issues: { nodes: LinearIssue[] } }[] } }>(apiKey, CONTENT_QUERY, { name: opts.contentProject }, f),
  ]);
  const projects: ProjectRow[] = [];
  const milestones: MilestoneRow[] = [];
  for (const node of p.teams.nodes[0]?.projects.nodes ?? []) {
    const mapped = mapProject(node);
    projects.push(mapped.project);
    milestones.push(...mapped.milestones);
  }
  const pieces = (c.projects.nodes[0]?.issues.nodes ?? []).map(mapPiece);
  return { projects, milestones, pieces };
}

/** Parámetros por sentencia: D1 acepta hasta 100. */
const MAX_PARAMS = 90;

function upsertStatements(db: D1Database, table: string, columns: string[], items: object[], syncedAt: string): D1PreparedStatement[] {
  const rows = items as Record<string, unknown>[];
  const cols = [...columns, "hash", "synced_at", "removed_at"];
  const perRow = cols.length;
  const chunk = Math.max(1, Math.floor(MAX_PARAMS / perRow));
  const out: D1PreparedStatement[] = [];
  for (let i = 0; i < rows.length; i += chunk) {
    const slice = rows.slice(i, i + chunk);
    const values = slice.map(() => `(${cols.map(() => "?").join(", ")})`).join(", ");
    const updates = cols.filter((c) => c !== "id").map((c) => `${c} = excluded.${c}`).join(", ");
    const params = slice.flatMap((r) => [...columns.map((c) => r[c] ?? null), r.hash, syncedAt, null]);
    out.push(db.prepare(`INSERT INTO ${table} (${cols.join(", ")}) VALUES ${values} ON CONFLICT (id) DO UPDATE SET ${updates}`).bind(...params));
  }
  return out;
}

function removeStatement(db: D1Database, table: string, ids: string[], at: string): D1PreparedStatement[] {
  const out: D1PreparedStatement[] = [];
  for (let i = 0; i < ids.length; i += MAX_PARAMS) {
    const slice = ids.slice(i, i + MAX_PARAMS);
    out.push(db.prepare(`UPDATE ${table} SET removed_at = ? WHERE id IN (${slice.map(() => "?").join(", ")})`).bind(at, ...slice));
  }
  return out;
}

export interface SyncResult {
  ok: boolean;
  message: string;
  written: number;
  removed: number;
}

/** Sincroniza todo. Registra el resultado (o el error) en linear_sync_state. */
export async function syncLinear(db: D1Database, apiKey: string | undefined, opts: { team?: string; contentProject?: string; fetchImpl?: typeof fetch } = {}): Promise<SyncResult> {
  const now = new Date().toISOString();
  if (!apiKey) return { ok: false, message: "Falta configurar la clave de Linear (LINEAR_API_KEY).", written: 0, removed: 0 };
  try {
    const snap = await fetchLinear(apiKey, { team: opts.team ?? "PER", contentProject: opts.contentProject ?? "Contenido", fetchImpl: opts.fetchImpl });
    const [ep, em, ec] = await db.batch([
      db.prepare("SELECT id, hash, removed_at FROM projects_cache"),
      db.prepare("SELECT id, hash, removed_at FROM milestones_cache"),
      db.prepare("SELECT id, hash, removed_at FROM content_pieces_cache"),
    ]);
    type E = { id: string; hash: string; removed_at: string | null };
    const pp = planSync(ep.results as E[], snap.projects);
    const pm = planSync(em.results as E[], snap.milestones);
    const pc = planSync(ec.results as E[], snap.pieces);
    const statements = [
      ...upsertStatements(db, "projects_cache", ["id", "name", "url", "vertical", "kind", "status_type", "status_name", "target_date", "progress"], pp.upsert, now),
      ...upsertStatements(db, "milestones_cache", ["id", "project_id", "name", "target_date", "progress", "sort"], pm.upsert, now),
      ...upsertStatements(db, "content_pieces_cache", ["id", "identifier", "title", "url", "channel", "format", "pillar", "state_type", "planned_date", "published_at"], pc.upsert, now),
      ...removeStatement(db, "projects_cache", pp.remove, now),
      ...removeStatement(db, "milestones_cache", pm.remove, now),
      ...removeStatement(db, "content_pieces_cache", pc.remove, now),
    ];
    const counts = { projects: snap.projects.length, milestones: snap.milestones.length, pieces: snap.pieces.length };
    statements.push(
      db.prepare("UPDATE linear_sync_state SET last_sync_at = ?, last_error = NULL, counts = json(?) WHERE key = 'linear'").bind(now, JSON.stringify(counts)),
    );
    await db.batch(statements);
    const written = pp.upsert.length + pm.upsert.length + pc.upsert.length;
    const removed = pp.remove.length + pm.remove.length + pc.remove.length;
    return { ok: true, message: `Sincronizado: ${counts.projects} proyectos, ${counts.milestones} hitos y ${counts.pieces} piezas (${written} cambios).`, written, removed };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Error desconocido";
    await db.prepare("UPDATE linear_sync_state SET last_error = ?, last_error_at = ? WHERE key = 'linear'").bind(message.slice(0, 300), now).run();
    return { ok: false, message: `No se pudo sincronizar con Linear: ${message}`, written: 0, removed: 0 };
  }
}
