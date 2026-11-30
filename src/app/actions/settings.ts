"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { saveSettings } from "@/lib/db/settings";
import { SETTINGS_FIELDS, parseSettings } from "@/lib/settings";
import type { Fields } from "@/lib/okr/forms";
import type { FormState } from "./okr";

export async function saveSettingsAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const values: Fields = Object.fromEntries(SETTINGS_FIELDS.map((n) => [n, typeof fd.get(n) === "string" ? (fd.get(n) as string) : null]));
  const parsed = parseSettings(values);
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    await saveSettings({ ...parsed.value }, admin.id);
  } catch {
    return { ok: false, errors: {}, message: "No pudimos guardar los ajustes. Probá de nuevo en un rato.", values };
  }
  revalidatePath("/", "layout");
  return { ok: true, errors: {}, message: "Ajustes guardados.", savedAt: Date.now() };
}
