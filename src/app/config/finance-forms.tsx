"use client";

import { useState } from "react";
import { createRecurringAction, saveAccountAction, saveCapAction } from "@/app/actions/finance";
import type { FormState } from "@/app/actions/okr";
import { Field, FormMessage, SubmitButton, inputClass, useFormAction } from "@/app/_components/form";
import type { CatalogOption } from "@/lib/commercial";

const pick = (s: FormState, n: string, d: string | number | null | undefined) => s.values?.[n] ?? (d == null ? "" : String(d));

export function CapForm({ cap, yellow, red, months }: { cap: number | null; yellow: number; red: number; months: number }) {
  const [state, action] = useFormAction(saveCapAction);
  const f = (name: string, label: string, value: string | number | null, hint?: string) => (
    <Field label={label} name={`cap-${name}`} error={state.errors[name]} hint={hint}>
      <input id={`cap-${name}`} name={name} inputMode="decimal" defaultValue={pick(state, name, value)} className={inputClass} aria-invalid={state.errors[name] ? true : undefined} />
    </Field>
  );
  return (
    <form action={action} key={state.n ?? 0} className="grid gap-3 md:grid-cols-2">
      {f("monotributo_cap", "Tope anual de tu categoría (pesos)", cap == null ? null : cap / 100, "Lo cargás vos: no viene de ARCA.")}
      {f("cap_months_warning", "Avisar cuando falten menos de (meses)", months)}
      {f("cap_yellow", "Amarillo desde (% del tope)", yellow)}
      {f("cap_red", "Rojo por encima de (% del tope)", red)}
      <div className="flex items-center gap-3 md:col-span-2">
        <SubmitButton>Guardar tope</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function AccountForm({ account }: { account?: { id: string; name: string; currency: string; opening_balance: number; opening_date: string; sort: number } }) {
  const [state, action] = useFormAction(saveAccountAction);
  const p = account ? `acc-${account.id}` : "acc-new";
  return (
    <form action={action} key={state.n ?? 0} className="grid gap-3 sm:grid-cols-5 sm:items-end">
      {account && <input type="hidden" name="id" value={account.id} />}
      <Field label="Nombre" name={`${p}-name`} error={state.errors.name} className="sm:col-span-2">
        <input id={`${p}-name`} name="name" defaultValue={pick(state, "name", account?.name)} className={inputClass} />
      </Field>
      <Field label="Moneda" name={`${p}-currency`} error={state.errors.currency}>
        <select id={`${p}-currency`} name="currency" defaultValue={pick(state, "currency", account?.currency ?? "ARS")} className={inputClass}>
          <option value="ARS">Pesos</option>
          <option value="USD">Dólares</option>
        </select>
      </Field>
      <Field label="Saldo inicial" name={`${p}-opening_balance`} error={state.errors.opening_balance}>
        <input id={`${p}-opening_balance`} name="opening_balance" inputMode="decimal" defaultValue={pick(state, "opening_balance", account ? account.opening_balance / 100 : 0)} className={inputClass} />
      </Field>
      <Field label="Al día" name={`${p}-opening_date`} error={state.errors.opening_date}>
        <input id={`${p}-opening_date`} name="opening_date" type="date" defaultValue={pick(state, "opening_date", account?.opening_date)} className={inputClass} />
      </Field>
      <input type="hidden" name="sort" value={account?.sort ?? 50} />
      <div className="flex items-center gap-3 sm:col-span-5">
        <SubmitButton variant={account ? "ghost" : "primary"}>{account ? "Guardar" : "Agregar cuenta"}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function RecurringForm({ accounts, incomeCategories, expenseCategories, month }: { accounts: { id: string; name: string }[]; incomeCategories: CatalogOption[]; expenseCategories: CatalogOption[]; month: string }) {
  const [state, action] = useFormAction(createRecurringAction);
  const [kind, setKind] = useState<"income" | "expense">(state.values?.kind === "income" ? "income" : "expense");
  const categories = kind === "income" ? incomeCategories : expenseCategories;
  const err = (n: string) => state.errors[n];
  return (
    <form action={action} key={state.n ?? 0} className="grid gap-3 sm:grid-cols-3">
      <Field label="Tipo" name="rec-kind">
        <select id="rec-kind" name="kind" defaultValue={kind} onChange={(e) => setKind(e.target.value as "income" | "expense")} className={inputClass}>
          <option value="expense">Egreso</option>
          <option value="income">Ingreso</option>
        </select>
      </Field>
      <Field label="Descripción" name="rec-description" error={err("description")}>
        <input id="rec-description" name="description" defaultValue={pick(state, "description", "")} placeholder="Monotributo" className={inputClass} />
      </Field>
      <Field label="Monto mensual" name="rec-amount" error={err("amount")} hint="En la moneda de la cuenta.">
        <input id="rec-amount" name="amount" inputMode="decimal" defaultValue={pick(state, "amount", "")} className={inputClass} />
      </Field>
      <Field label="Categoría" name="rec-category_key" error={err("category_key")}>
        <select id="rec-category_key" name="category_key" key={kind} defaultValue={pick(state, "category_key", categories[0]?.key)} className={inputClass}>
          {categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
      </Field>
      <Field label="Cuenta" name="rec-account_id" error={err("account_id")}>
        <select id="rec-account_id" name="account_id" defaultValue={pick(state, "account_id", accounts[0]?.id)} className={inputClass}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </Field>
      <Field label="Día del mes (1 a 28)" name="rec-day_of_month" error={err("day_of_month")}>
        <input id="rec-day_of_month" name="day_of_month" inputMode="numeric" defaultValue={pick(state, "day_of_month", 10)} className={inputClass} />
      </Field>
      <Field label="Desde (mes)" name="rec-start_month" error={err("start_month")}>
        <input id="rec-start_month" name="start_month" type="month" defaultValue={pick(state, "start_month", month)} className={inputClass} />
      </Field>
      <Field label="Hasta (opcional)" name="rec-end_month" error={err("end_month")}>
        <input id="rec-end_month" name="end_month" type="month" defaultValue={pick(state, "end_month", "")} className={inputClass} />
      </Field>
      <Field label="Proveedor o cliente" name="rec-counterparty">
        <input id="rec-counterparty" name="counterparty" defaultValue={pick(state, "counterparty", "")} className={inputClass} />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-3">
        <SubmitButton>Agregar recurrente</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
