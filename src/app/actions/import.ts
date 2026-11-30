"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { applyImportChunk, getImportContext, recordImportBatch } from "@/lib/db/import";
import { buildImportPlan, type ImportPlan } from "@/lib/import/scrappy";
import { todayCordoba } from "@/lib/time";

/**
 * Importación de Scrappy (solo admin). El archivo se lee en el navegador y se
 * manda como texto: nunca se guarda ni se sube al repo. La vista previa no
 * escribe; aplicar escribe una tanda por llamada.
 */

const MAX_CHARS = 900_000;

export interface PreviewResult {
  ok: boolean;
  message?: string;
  plan?: Pick<ImportPlan, "newIndustries" | "warnings" | "missingColumns" | "total" | "skipped"> & {
    create: { name: string; stage: string; status: string; line: number }[];
    update: { name: string; changes: { field: string; from: string | number | null; to: string | number | null }[] }[];
  };
}

async function plan(text: string) {
  const { existing, industries } = await getImportContext();
  return buildImportPlan(text, existing, industries, todayCordoba());
}

export async function previewImportAction(text: string): Promise<PreviewResult> {
  await requireAdmin();
  if (typeof text !== "string" || !text.trim()) return { ok: false, message: "El archivo está vacío." };
  if (text.length > MAX_CHARS) return { ok: false, message: "El archivo es demasiado grande. Exportá menos prospectos por vez (filtrá por lista)." };
  try {
    const p = await plan(text);
    if (p.missingColumns.length) return { ok: false, message: `No parece un export de Scrappy: faltan las columnas ${p.missingColumns.join(", ")}.` };
    return {
      ok: true,
      plan: {
        ...p,
        create: p.create.map((c) => ({ name: c.company, stage: c.stage_key, status: c.status, line: c.line })),
        update: p.update.map((u) => ({ name: u.name, changes: u.changes })),
      },
    };
  } catch {
    return { ok: false, message: "No pudimos leer el archivo. Revisá que sea el CSV exportado de Scrappy." };
  }
}

export interface ApplyResult {
  ok: boolean;
  message?: string;
  created: number;
  updated: number;
  remaining: number;
  skipped: number;
}

/** Aplica una tanda. La pantalla la llama hasta que `remaining` sea 0. */
export async function applyImportAction(text: string, filename: string | null, finished: { created: number; updated: number } | null): Promise<ApplyResult> {
  const admin = await requireAdmin();
  if (typeof text !== "string" || !text.trim() || text.length > MAX_CHARS) return { ok: false, message: "Archivo inválido.", created: 0, updated: 0, remaining: 0, skipped: 0 };
  try {
    const p = await plan(text);
    if (p.missingColumns.length) return { ok: false, message: "No parece un export de Scrappy.", created: 0, updated: 0, remaining: 0, skipped: 0 };
    // Última llamada: no queda nada; se registra la importación.
    if (finished && p.create.length === 0 && p.update.length === 0) {
      await recordImportBatch(filename, { ...finished, skipped: p.skipped.length - finished.created - finished.updated }, admin.id);
      revalidatePath("/comercial");
      revalidatePath("/");
      return { ok: true, created: 0, updated: 0, remaining: 0, skipped: p.skipped.length };
    }
    const r = await applyImportChunk(p, admin.id);
    return { ok: true, ...r, skipped: p.skipped.length };
  } catch {
    return { ok: false, message: "No pudimos guardar la importación. Lo ya importado quedó guardado; podés volver a intentar sin duplicar.", created: 0, updated: 0, remaining: 0, skipped: 0 };
  }
}
