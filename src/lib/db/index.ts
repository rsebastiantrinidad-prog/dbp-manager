import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Acceso a D1, solo del lado del servidor. El navegador nunca habla directo con
 * la base. Cada pantalla agrupa sus lecturas en un `batch` (tope de 50 consultas
 * por invocación en el plan gratuito, spec técnico sección 4).
 */
export async function getEnv(): Promise<CloudflareEnv> {
  return (await getCloudflareContext({ async: true })).env;
}

export async function getDb(): Promise<D1Database> {
  return (await getEnv()).DB;
}

export type DataMode = "real" | "mock" | "local";

export async function getDataMode(): Promise<DataMode> {
  const mode = String((await getEnv()).DATA_MODE ?? "real");
  return mode === "mock" || mode === "local" ? mode : "real";
}

export const nowIso = () => new Date().toISOString();
