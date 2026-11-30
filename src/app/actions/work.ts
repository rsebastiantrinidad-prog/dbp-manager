"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireUserId } from "@/lib/auth/session";
import { addPieceMetric, getWorkData, runLinearSync, saveRisk, saveSector, setRiskStatus } from "@/lib/db/ops";
import { saveSettings } from "@/lib/db/settings";
import { RISK_FORM_FIELDS, parseRisk, parseRiskStatus, parseSector } from "@/lib/ops/forms";
import { parseChannelGoals, parsePieceMetric } from "@/lib/marketing/forms";
import { CHANNELS } from "@/lib/linear/map";
import type { Fields } from "@/lib/okr/forms";
import { todayCordoba } from "@/lib/time";
import type { FormState } from "./okr";

/** Operaciones y Marketing: riesgos, métricas de piezas, sectores y sincronización. */

const fields = (fd: FormData, names: readonly string[]): Fields =>
  Object.fromEntries(names.map((n) => [n, typeof fd.get(n) === "string" ? (fd.get(n) as string) : null]));
const idOf = (fd: FormData, name = "id") => {
  const v = fd.get(name);
  return typeof v === "string" && v.length > 0 && v.length <= 64 && /^[\w-]+$/.test(v) ? v : null;
};
const ERROR = "No pudimos guardar el cambio. Probá de nuevo en un rato.";

function refresh() {
  revalidatePath("/");
  revalidatePath("/operaciones");
  revalidatePath("/marketing");
  revalidatePath("/config");
}

export async function syncNowAction(): Promise<FormState> {
  await requireUserId();
  const r = await runLinearSync();
  refresh();
  return { ok: r.ok, errors: {}, message: r.message };
}

export async function saveRiskAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUserId();
  const values = fields(fd, RISK_FORM_FIELDS);
  const { projects } = await getWorkData();
  const parsed = parseRisk(values, projects.map((p) => p.id));
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    if (!(await saveRisk(idOf(fd), parsed.value, userId))) return { ok: false, errors: {}, message: "El riesgo no existe.", values };
  } catch {
    return { ok: false, errors: {}, message: ERROR, values };
  }
  refresh();
  return { ok: true, errors: {}, message: "Riesgo guardado.", savedAt: Date.now() };
}

export async function riskStatusAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUserId();
  const id = idOf(fd);
  const values = fields(fd, ["status", "reason"]);
  const parsed = parseRiskStatus(values);
  if (!id) return { ok: false, errors: {}, message: "El riesgo no existe." };
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    if (!(await setRiskStatus(id, parsed.value.status, parsed.value.reason, userId))) return { ok: false, errors: {}, message: "El riesgo no existe." };
  } catch {
    return { ok: false, errors: {}, message: ERROR };
  }
  refresh();
  return { ok: true, errors: {}, message: "Estado actualizado.", savedAt: Date.now() };
}

export async function addPieceMetricAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUserId();
  const id = idOf(fd, "piece_id");
  const values = fields(fd, ["measured_on", "impressions", "reactions", "comments", "shares"]);
  const parsed = parsePieceMetric(values, todayCordoba());
  if (!id) return { ok: false, errors: {}, message: "La pieza no existe." };
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    if (!(await addPieceMetric(id, parsed.value, userId))) return { ok: false, errors: {}, message: "La pieza no existe." };
  } catch {
    return { ok: false, errors: {}, message: ERROR, values };
  }
  refresh();
  return { ok: true, errors: {}, message: "Métricas guardadas.", savedAt: Date.now() };
}

export async function saveSectorAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = idOf(fd, "foco_id");
  const name = String(fd.get("name") ?? "").trim();
  const values = fields(fd, ["vertical", "weekly_goal"]);
  const parsed = parseSector(values);
  if (!id || !name) return { ok: false, errors: {}, message: "Sector inválido." };
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    await saveSector(id, name, parsed.value.vertical, parsed.value.weekly_goal, admin.id);
  } catch {
    return { ok: false, errors: {}, message: ERROR, values };
  }
  refresh();
  return { ok: true, errors: {}, message: "Guardado.", savedAt: Date.now() };
}

export async function saveMarketingSettingsAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const values = fields(fd, [...CHANNELS.map((c) => `goal_${c}`), "unmeasured_days", "deliverable_window_days"]);
  const goals = parseChannelGoals(values, CHANNELS);
  const errors: Record<string, string> = goals.ok ? {} : { ...goals.errors };
  const int = (v: string | null | undefined, min: number, max: number) => (/^\d+$/.test((v ?? "").trim()) && Number(v) >= min && Number(v) <= max ? Number(v) : null);
  const unmeasured = int(values.unmeasured_days, 1, 60);
  const window = int(values.deliverable_window_days, 1, 90);
  if (unmeasured == null) errors.unmeasured_days = "Entre 1 y 60 días.";
  if (window == null) errors.deliverable_window_days = "Entre 1 y 90 días.";
  if (!goals.ok || Object.keys(errors).length) return { ok: false, errors, values };
  try {
    await saveSettings({ channel_goals: goals.value, unmeasured_days: unmeasured, deliverable_window_days: window }, admin.id);
  } catch {
    return { ok: false, errors: {}, message: ERROR, values };
  }
  refresh();
  return { ok: true, errors: {}, message: "Ajustes guardados.", savedAt: Date.now() };
}
