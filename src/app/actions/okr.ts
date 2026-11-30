"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireUserId } from "@/lib/auth/session";
import {
  createKeyResult,
  createObjective,
  getKeyResultType,
  recordKrUpdate,
  saveWeeklyNote,
  setKeyResultDisabled,
  setObjectiveDisabled,
  updateKeyResult,
  updateObjective,
} from "@/lib/db/okr";
import { parseKeyResult, parseKrUpdate, parseObjective, type Errors, type Fields } from "@/lib/okr/forms";
import { isIsoDate, weekStart } from "@/lib/time";
import { METRICS } from "@/lib/metrics";

/**
 * Cambios de objetivos, Key Results y notas (spec técnico, sección 9). Cada
 * acción valida permisos, valida datos y escribe con su historial en un lote.
 * Son alcanzables por POST directo: nunca confiar en lo que mande el formulario.
 */

/**
 * `values` devuelve lo enviado cuando hay errores (React vacía el formulario
 * después de cada acción). `savedAt` cambia en cada guardado: sirve para vaciar los formularios de alta. */
export type FormState = { ok: boolean; errors: Errors; message?: string; savedAt?: number; values?: Fields; n?: number };

const fields = (fd: FormData, names: string[]): Fields =>
  Object.fromEntries(names.map((n) => [n, typeof fd.get(n) === "string" ? (fd.get(n) as string) : null]));

const idOf = (fd: FormData) => {
  const id = fd.get("id");
  return typeof id === "string" && /^[0-9A-Z]{26}$/.test(id) ? id : null;
};

const ERROR = "No pudimos guardar el cambio. Probá de nuevo en un rato.";

function refresh() {
  revalidatePath("/");
  revalidatePath("/config");
}

export async function saveObjectiveAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const values = fields(fd, ["title", "quarter", "vertical", "description", "sort"]);
  const parsed = parseObjective(values);
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    const id = idOf(fd);
    if (id) {
      if (!(await updateObjective(id, parsed.value, admin.id))) return { ok: false, errors: {}, message: "El objetivo no existe." };
    } else {
      await createObjective(parsed.value, admin.id);
    }
  } catch {
    return { ok: false, errors: {}, message: ERROR, values };
  }
  refresh();
  return { ok: true, errors: {}, message: "Guardado.", savedAt: Date.now() };
}

export async function toggleObjectiveAction(fd: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = idOf(fd);
  if (!id) return;
  await setObjectiveDisabled(id, fd.get("disable") === "1", admin.id);
  refresh();
}

export async function saveKeyResultAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const values = fields(fd, ["title", "type", "metric_key", "unit", "start_value", "target_value", "target_date", "sort"]);
  const parsed = parseKeyResult(values, METRICS.map((m) => m.key));
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    const id = idOf(fd);
    if (id) {
      if (!(await updateKeyResult(id, parsed.value, admin.id))) return { ok: false, errors: {}, message: "El Key Result no existe." };
    } else {
      const objectiveId = fd.get("objective_id");
      if (typeof objectiveId !== "string" || !(await createKeyResult(objectiveId, parsed.value, admin.id))) {
        return { ok: false, errors: {}, message: "El objetivo no existe." };
      }
    }
  } catch {
    return { ok: false, errors: {}, message: ERROR, values };
  }
  refresh();
  return { ok: true, errors: {}, message: "Guardado.", savedAt: Date.now() };
}

export async function toggleKeyResultAction(fd: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = idOf(fd);
  if (!id) return;
  await setKeyResultDisabled(id, fd.get("disable") === "1", admin.id);
  refresh();
}

export async function updateKrAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUserId();
  const id = idOf(fd);
  const kr = id ? await getKeyResultType(id) : null;
  if (!id || !kr) return { ok: false, errors: {}, message: "El Key Result no existe." };
  const values = fields(fd, ["value", "is_done", "note"]);
  const parsed = parseKrUpdate(kr.type, values);
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    if (!(await recordKrUpdate(id, parsed.value, userId))) return { ok: false, errors: {}, message: "Este Key Result no se actualiza a mano." };
  } catch {
    return { ok: false, errors: {}, message: ERROR };
  }
  refresh();
  return { ok: true, errors: {}, message: "Actualizado." };
}

export async function saveNoteAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUserId();
  const week = fd.get("week_start");
  const body = fd.get("body");
  if (typeof week !== "string" || !isIsoDate(week) || weekStart(week) !== week) return { ok: false, errors: {}, message: "Semana inválida." };
  if (typeof body !== "string" || body.length > 20_000) return { ok: false, errors: { body: "La nota es demasiado larga." }, values: { body: typeof body === "string" ? body : "" } };
  try {
    await saveWeeklyNote(week, body.trim(), userId);
  } catch {
    return { ok: false, errors: {}, message: ERROR };
  }
  revalidatePath("/");
  return { ok: true, errors: {}, message: "Nota guardada." };
}
