import "server-only";
import { getEnv } from ".";
import type { FocusRow } from "@/lib/ops";
import type { IsoDate } from "@/lib/time";

/**
 * Lectura de PoM (solo lectura, spec técnico 12). Único lugar que conoce el
 * esquema de pom-db: si PoM cambia, solo se toca este archivo. Consultas
 * SELECT fijas; el binding no impone solo lectura, es una convención.
 *
 * Esquema leído de pom-app (migraciones 0005 y 0006): `users(id, email)`,
 * `focos(id, user_id, name, archived_at)` y `pom_sessions(sector, user_id,
 * pom_day, discarded_at, interrupted_at)`.
 */

export interface PomFoco {
  id: string;
  name: string;
}

type PomEnv = { POM_DB?: D1Database };

async function pomDb(): Promise<D1Database | null> {
  return ((await getEnv()) as unknown as PomEnv).POM_DB ?? null;
}

/** Focos y bloques por foco y por día de la persona con ese mail. Sin binding o con error: vacío. */
export async function readPom(email: string, from: IsoDate, to: IsoDate): Promise<{ available: boolean; focos: PomFoco[]; rows: FocusRow[] }> {
  const db = await pomDb();
  if (!db) return { available: false, focos: [], rows: [] };
  try {
    const [focos, rows] = await db.batch([
      db
        .prepare("SELECT f.id, f.name FROM focos f JOIN users u ON u.id = f.user_id WHERE u.email = ? AND f.archived_at IS NULL ORDER BY f.sort, f.name")
        .bind(email),
      db
        .prepare(
          `SELECT s.sector AS foco_id, s.pom_day, count(*) AS blocks FROM pom_sessions s JOIN users u ON u.id = s.user_id
           WHERE u.email = ? AND s.pom_day BETWEEN ? AND ? AND s.discarded_at IS NULL AND s.interrupted_at IS NULL
           GROUP BY s.sector, s.pom_day`,
        )
        .bind(email, from, to),
    ]);
    return { available: true, focos: focos.results as unknown as PomFoco[], rows: rows.results as unknown as FocusRow[] };
  } catch {
    // Base local vacía (desarrollo) o esquema distinto: se muestra como no disponible.
    return { available: false, focos: [], rows: [] };
  }
}
