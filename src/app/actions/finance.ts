"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import {
  createRecurring,
  createTransaction,
  getFinanceCatalogs,
  saveAccount,
  setAccountDisabled,
  setRecurringDisabled,
  settleTransaction,
  voidTransaction,
} from "@/lib/db/finance";
import { saveSettings } from "@/lib/db/settings";
import { TRANSACTION_FIELDS, parseAccount, parseRecurring, parseSettle, parseTransaction, parseVoid } from "@/lib/finance/forms";
import { toCents } from "@/lib/money";
import type { Fields } from "@/lib/okr/forms";
import { todayCordoba } from "@/lib/time";
import type { FormState } from "./okr";

/** Finanzas: solo admin (funcional 14.7). Validan y escriben con historial. */

const fields = (fd: FormData, names: readonly string[]): Fields =>
  Object.fromEntries(names.map((n) => [n, typeof fd.get(n) === "string" ? (fd.get(n) as string) : null]));
const idOf = (fd: FormData, name = "id") => {
  const v = fd.get(name);
  return typeof v === "string" && /^[0-9A-Za-z_]{3,40}$/.test(v) ? v : null;
};
const ERROR = "No pudimos guardar el cambio. Probá de nuevo en un rato.";

function refresh() {
  revalidatePath("/finanzas");
  revalidatePath("/");
  revalidatePath("/config");
}

export async function createTransactionAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const values = fields(fd, TRANSACTION_FIELDS);
  const { catalogs, commercial } = await getFinanceCatalogs();
  const parsed = parseTransaction(values, catalogs, todayCordoba(), commercial.rateUsdArs);
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    await createTransaction(parsed.value, admin.id);
  } catch {
    return { ok: false, errors: {}, message: ERROR, values };
  }
  refresh();
  return { ok: true, errors: {}, message: "Movimiento guardado.", savedAt: Date.now() };
}

export async function settleAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = idOf(fd);
  const values = fields(fd, ["settled_date"]);
  const parsed = parseSettle(values, todayCordoba());
  if (!id) return { ok: false, errors: {}, message: "El movimiento no existe." };
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    if (!(await settleTransaction(id, parsed.value.settled_date, admin.id))) return { ok: false, errors: {}, message: "Ya no está pendiente." };
  } catch {
    return { ok: false, errors: {}, message: ERROR };
  }
  refresh();
  return { ok: true, errors: {}, message: "Listo.", savedAt: Date.now() };
}

export async function voidAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = idOf(fd);
  const values = fields(fd, ["reason"]);
  const parsed = parseVoid(values);
  if (!id) return { ok: false, errors: {}, message: "El movimiento no existe." };
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    if (!(await voidTransaction(id, parsed.value.reason, admin.id))) return { ok: false, errors: {}, message: "Ya estaba anulado." };
  } catch {
    return { ok: false, errors: {}, message: ERROR };
  }
  refresh();
  return { ok: true, errors: {}, message: "Movimiento anulado.", savedAt: Date.now() };
}

export async function saveAccountAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const values = fields(fd, ["name", "currency", "opening_balance", "opening_date", "sort"]);
  const parsed = parseAccount(values);
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    if (!(await saveAccount(idOf(fd), parsed.value, admin.id))) {
      return { ok: false, errors: {}, message: "No se puede cambiar la moneda de una cuenta con movimientos.", values };
    }
  } catch {
    return { ok: false, errors: {}, message: ERROR, values };
  }
  refresh();
  return { ok: true, errors: {}, message: "Cuenta guardada.", savedAt: Date.now() };
}

export async function toggleAccountAction(fd: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = idOf(fd);
  if (!id) return;
  await setAccountDisabled(id, fd.get("disable") === "1", admin.id);
  refresh();
}

export async function createRecurringAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const values = fields(fd, ["kind", "amount", "category_key", "account_id", "counterparty", "description", "day_of_month", "start_month", "end_month"]);
  const { catalogs } = await getFinanceCatalogs();
  const parsed = parseRecurring(values, catalogs);
  if (!parsed.ok) return { ok: false, errors: parsed.errors, values };
  try {
    await createRecurring(parsed.value, admin.id);
  } catch {
    return { ok: false, errors: {}, message: ERROR, values };
  }
  refresh();
  return { ok: true, errors: {}, message: "Recurrente guardado.", savedAt: Date.now() };
}

export async function toggleRecurringAction(fd: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = idOf(fd);
  if (!id) return;
  await setRecurringDisabled(id, fd.get("disable") === "1", admin.id);
  refresh();
}

/** Tope de monotributo y sus umbrales. */
export async function saveCapAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const values = fields(fd, ["monotributo_cap", "cap_yellow", "cap_red", "cap_months_warning"]);
  const errors: Record<string, string> = {};
  const capText = (values.monotributo_cap ?? "").trim();
  const cap = capText ? toCents(capText) : null;
  if (capText && (cap == null || cap <= 0)) errors.monotributo_cap = "Monto inválido.";
  const int = (v: string | null | undefined) => (/^\d+$/.test((v ?? "").trim()) ? Number(v) : null);
  const yellow = int(values.cap_yellow);
  const red = int(values.cap_red);
  const months = int(values.cap_months_warning);
  if (yellow == null || yellow > 100) errors.cap_yellow = "Entre 0 y 100.";
  if (red == null || red > 100) errors.cap_red = "Entre 0 y 100.";
  else if (yellow != null && red <= yellow) errors.cap_red = "Tiene que ser mayor que el aviso amarillo.";
  if (months == null || months > 24) errors.cap_months_warning = "Entre 0 y 24 meses.";
  if (Object.keys(errors).length) return { ok: false, errors, values };
  try {
    await saveSettings({ monotributo_cap: cap, cap_thresholds: { yellow, red }, cap_months_warning: months }, admin.id);
  } catch {
    return { ok: false, errors: {}, message: ERROR, values };
  }
  refresh();
  return { ok: true, errors: {}, message: "Tope guardado.", savedAt: Date.now() };
}
