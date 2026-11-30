"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireUserId } from "@/lib/auth/session";
import { addInteraction, anonymizeLead, changeStage, createLead, getLeadCatalogs, setPause, updateLead } from "@/lib/db/leads";
import { savePinnedMetrics } from "@/lib/db/metrics";
import { LEAD_FIELDS, parseInteraction, parseLead, parsePause, parseStageChange } from "@/lib/commercial/forms";
import { MAX_PINNED, METRICS } from "@/lib/metrics";
import { parseNumber, type Fields } from "@/lib/okr/forms";
import { todayCordoba } from "@/lib/time";
import type { FormState } from "./okr";

/**
 * Cambios de Comercial (spec técnico 9). Validan permisos y datos, y escriben
 * con su historial en un lote. Alcanzables por POST directo.
 */

const fields = (fd: FormData, names: readonly string[]): Fields =>
  Object.fromEntries(names.map((n) => [n, typeof fd.get(n) === "string" ? (fd.get(n) as string) : null]));

const leadIdOf = (fd: FormData) => {
  const id = fd.get("lead_id");
  return typeof id === "string" && /^[0-9A-Z]{26}$/.test(id) ? id : null;
};

const ERROR = "No pudimos guardar el cambio. Probá de nuevo en un rato.";
const NOT_FOUND = "El lead no existe o está anonimizado.";

function refresh() {
  revalidatePath("/");
  revalidatePath("/comercial");
}

export async function saveLeadAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUserId();
  const values = fields(fd, [...LEAD_FIELDS, "stage_key"]);
  const catalogs = await getLeadCatalogs();
  const parsed = parseLead(values, catalogs);
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  let createdId: string | null = null;
  try {
    const id = leadIdOf(fd);
    if (id) {
      if (!(await updateLead(id, parsed.value, userId))) return { ok: false, errors: {}, message: NOT_FOUND, values };
    } else {
      // El alta arranca en una etapa abierta; ganar o perder es un cambio de etapa.
      const stage = catalogs.stages.find((s) => s.key === values.stage_key && !s.is_terminal) ?? catalogs.stages.find((s) => !s.is_terminal);
      if (!stage) return { ok: false, errors: {}, message: "No hay etapas configuradas.", values };
      createdId = await createLead(parsed.value, stage.key, userId);
    }
  } catch {
    return { ok: false, errors: {}, message: ERROR, values };
  }
  refresh();
  // Después del alta se abre la ficha del lead nuevo (redirect va fuera del try).
  if (createdId) redirect(`/comercial?tab=leads&lead=${createdId}`);
  return { ok: true, errors: {}, message: "Lead guardado.", savedAt: Date.now() };
}

export async function addInteractionAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUserId();
  const id = leadIdOf(fd);
  const values = fields(fd, ["date", "type", "summary", "next_action_date", "next_action_text"]);
  if (!id) return { ok: false, errors: {}, message: NOT_FOUND };
  const parsed = parseInteraction(values, todayCordoba());
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    if (!(await addInteraction(id, parsed.value, userId))) return { ok: false, errors: {}, message: NOT_FOUND, values };
  } catch {
    return { ok: false, errors: {}, message: ERROR, values };
  }
  refresh();
  return { ok: true, errors: {}, message: "Interacción registrada.", savedAt: Date.now() };
}

export async function changeStageAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUserId();
  const id = leadIdOf(fd);
  const values = fields(fd, ["stage_key", "lost_reason"]);
  if (!id) return { ok: false, errors: {}, message: NOT_FOUND };
  const parsed = parseStageChange(values, (await getLeadCatalogs()).stages);
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    if (!(await changeStage(id, parsed.value, userId))) return { ok: false, errors: {}, message: NOT_FOUND, values };
  } catch {
    return { ok: false, errors: {}, message: ERROR, values };
  }
  refresh();
  return { ok: true, errors: {}, message: "Etapa actualizada.", savedAt: Date.now() };
}

export async function pauseAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUserId();
  const id = leadIdOf(fd);
  const values = fields(fd, ["action", "paused_until"]);
  if (!id) return { ok: false, errors: {}, message: NOT_FOUND };
  const parsed = parsePause(values, todayCordoba());
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    if (!(await setPause(id, parsed.value, userId))) return { ok: false, errors: {}, message: "No se puede cambiar el estado de este lead.", values };
  } catch {
    return { ok: false, errors: {}, message: ERROR, values };
  }
  refresh();
  return { ok: true, errors: {}, message: parsed.value.status === "paused" ? "Lead pausado." : "Lead retomado.", savedAt: Date.now() };
}

export async function savePinnedAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const errors: Record<string, string> = {};
  const items = METRICS.map((m, i) => {
    const target = fd.get(`target_${m.key}`);
    const sortRaw = fd.get(`sort_${m.key}`);
    const targetValue = typeof target === "string" && target.trim() ? parseNumber(target) : null;
    if (typeof target === "string" && target.trim() && targetValue == null) errors[`target_${m.key}`] = "Número inválido.";
    const sort = typeof sortRaw === "string" && sortRaw.trim() ? Number.parseInt(sortRaw, 10) : i;
    // Las metas de dinero se cargan en unidades y se guardan en centavos.
    const stored = targetValue != null && m.format === "money" ? Math.round(targetValue * 100) : targetValue;
    return { metric_key: m.key, pinned: fd.get(`pin_${m.key}`) === "1", sort: Number.isNaN(sort) ? i : sort, target_value: stored };
  });
  if (items.filter((i) => i.pinned).length > MAX_PINNED) errors.pinned = `Se pueden anclar hasta ${MAX_PINNED} métricas.`;
  if (Object.keys(errors).length) return { ok: false, errors };
  try {
    await savePinnedMetrics(items, admin.id);
  } catch {
    return { ok: false, errors: {}, message: ERROR };
  }
  revalidatePath("/");
  revalidatePath("/config");
  revalidatePath("/comercial");
  return { ok: true, errors: {}, message: "Métricas guardadas.", savedAt: Date.now() };
}

/** Anonimiza un lead (pedido de supresión). No se puede deshacer: pide escribir ANONIMIZAR. */
export async function anonymizeAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = leadIdOf(fd);
  if (!id) return { ok: false, errors: {}, message: NOT_FOUND };
  if (String(fd.get("confirm") ?? "").trim().toUpperCase() !== "ANONIMIZAR") {
    return { ok: false, errors: { confirm: "Escribí ANONIMIZAR para confirmar." } };
  }
  try {
    if (!(await anonymizeLead(id, admin.id))) return { ok: false, errors: {}, message: NOT_FOUND };
  } catch {
    return { ok: false, errors: {}, message: ERROR };
  }
  refresh();
  return { ok: true, errors: {}, message: "Lead anonimizado.", savedAt: Date.now() };
}
