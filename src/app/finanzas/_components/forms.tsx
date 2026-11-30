"use client";

import { useState } from "react";
import { createTransactionAction, settleAction, voidAction } from "@/app/actions/finance";
import type { FormState } from "@/app/actions/okr";
import { Field, FormMessage, SubmitButton, inputClass, useFormAction } from "@/app/_components/form";
import type { CatalogOption } from "@/lib/commercial";

const pick = (s: FormState, n: string, d = "") => s.values?.[n] ?? d;

export interface AccountOption {
  id: string;
  name: string;
  currency: "ARS" | "USD";
}

/** Alta rápida: fecha, tipo, monto, categoría y cuenta alcanzan (funcional 14.6). */
export function TransactionForm({
  accounts,
  incomeCategories,
  expenseCategories,
  today,
  referenceRate,
}: {
  accounts: AccountOption[];
  incomeCategories: CatalogOption[];
  expenseCategories: CatalogOption[];
  today: string;
  referenceRate: number | null;
}) {
  const [state, action] = useFormAction(createTransactionAction);
  // Campos no controlados (defaultValue/defaultChecked): React reinicia el formulario
  // después de cada envío y un campo controlado podía quedar distinto de lo que se ve.
  const [kind, setKind] = useState<"income" | "expense">(state.values?.kind === "expense" ? "expense" : "income");
  const [accountId, setAccountId] = useState(state.values?.account_id ?? accounts[0]?.id ?? "");
  const [status, setStatus] = useState<"settled" | "pending">(state.values?.status === "pending" ? "pending" : "settled");
  const account = accounts.find((a) => a.id === accountId);
  const categories = kind === "income" ? incomeCategories : expenseCategories;
  const err = (n: string) => state.errors[n];
  const inv = (n: string) => (err(n) ? { "aria-invalid": true as const, "aria-describedby": `tx-${n}-error` } : {});

  return (
    <form action={action} key={state.n ?? 0} className="grid gap-3 sm:grid-cols-2">
      <fieldset className="sm:col-span-2">
        <legend className="mb-1 text-xs font-semibold text-muted">Tipo</legend>
        <div className="flex gap-2">
          {(["income", "expense"] as const).map((k) => (
            <label key={k} className={`press cursor-pointer rounded-full border px-4 py-1.5 text-sm font-semibold ${kind === k ? "border-primary bg-primary text-primary-fg" : "border-line"}`}>
              <input type="radio" name="kind" value={k} defaultChecked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              {k === "income" ? "Ingreso" : "Egreso"}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label={`Monto${account ? ` (${account.currency === "USD" ? "dólares" : "pesos"})` : ""}`} name="tx-amount" error={err("amount")}>
        <input id="tx-amount" name="amount" inputMode="decimal" required defaultValue={pick(state, "amount")} className={inputClass} {...inv("amount")} />
      </Field>
      <Field label="Cuenta" name="tx-account_id" error={err("account_id")}>
        <select id="tx-account_id" name="account_id" defaultValue={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({a.currency === "USD" ? "US$" : "$"})
            </option>
          ))}
        </select>
      </Field>
      <Field label="Categoría" name="tx-category_key" error={err("category_key")}>
        <select id="tx-category_key" name="category_key" key={kind} defaultValue={pick(state, "category_key", categories[0]?.key)} className={inputClass}>
          {categories.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label={kind === "income" ? "Fecha (de la factura, si hay)" : "Fecha"} name="tx-date" error={err("date")}>
        <input id="tx-date" name="date" type="date" defaultValue={pick(state, "date", today)} className={inputClass} />
      </Field>
      <Field label={kind === "income" ? "Cliente" : "Proveedor"} name="tx-counterparty">
        <input id="tx-counterparty" name="counterparty" defaultValue={pick(state, "counterparty")} className={inputClass} />
      </Field>
      <Field label="Descripción" name="tx-description">
        <input id="tx-description" name="description" defaultValue={pick(state, "description")} className={inputClass} />
      </Field>
      {kind === "income" && (
        <Field label="Número de factura C (si se facturó)" name="tx-invoice_number" hint="Solo los ingresos con factura cuentan para el tope de monotributo.">
          <input id="tx-invoice_number" name="invoice_number" defaultValue={pick(state, "invoice_number")} className={inputClass} />
        </Field>
      )}
      {account?.currency === "USD" && (
        <Field label="Cotización (pesos por dólar)" name="tx-rate" error={err("rate")} hint={referenceRate ? `Si queda vacío, se usa la de referencia (${referenceRate}).` : "No hay cotización de referencia cargada."}>
          <input id="tx-rate" name="rate" inputMode="decimal" defaultValue={pick(state, "rate")} className={inputClass} {...inv("rate")} />
        </Field>
      )}
      <fieldset className="sm:col-span-2">
        <legend className="mb-1 text-xs font-semibold text-muted">Estado</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" name="status" value="settled" defaultChecked={status === "settled"} onChange={() => setStatus("settled")} />
            {kind === "income" ? "Ya cobrado" : "Ya pagado"}
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="status" value="pending" defaultChecked={status === "pending"} onChange={() => setStatus("pending")} />
            Pendiente
          </label>
        </div>
      </fieldset>
      {status === "settled" ? (
        <Field label={kind === "income" ? "Fecha de cobro" : "Fecha de pago"} name="tx-settled_date" error={err("settled_date")} hint="Si queda vacía, la del movimiento.">
          <input id="tx-settled_date" name="settled_date" type="date" max={today} defaultValue={pick(state, "settled_date")} className={inputClass} {...inv("settled_date")} />
        </Field>
      ) : (
        <Field label={kind === "income" ? "Fecha esperada de cobro" : "Fecha esperada de pago"} name="tx-expected_date" error={err("expected_date")}>
          <input id="tx-expected_date" name="expected_date" type="date" defaultValue={pick(state, "expected_date")} className={inputClass} />
        </Field>
      )}
      <div className="flex items-center gap-3 sm:col-span-2">
        <SubmitButton>Guardar movimiento</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function SettleForm({ id, kind, today, compact = false }: { id: string; kind: "income" | "expense"; today: string; compact?: boolean }) {
  const [state, action] = useFormAction(settleAction);
  const label = kind === "income" ? "Marcar cobrado" : "Marcar pagado";
  return (
    <form action={action} key={state.n ?? 0} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <Field label={kind === "income" ? "Cobrado el" : "Pagado el"} name={`settle-${id}`} error={state.errors.settled_date} className={compact ? "w-40" : ""}>
        <input id={`settle-${id}`} name="settled_date" type="date" max={today} defaultValue={today} className={inputClass} />
      </Field>
      <SubmitButton variant="ghost">{label}</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function VoidForm({ id }: { id: string }) {
  const [state, action] = useFormAction(voidAction);
  return (
    <form action={action} key={state.n ?? 0} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <Field label="Motivo de la anulación" name={`void-${id}`} error={state.errors.reason}>
        <input id={`void-${id}`} name="reason" required defaultValue={pick(state, "reason")} className={inputClass} placeholder="Cargado dos veces, monto equivocado…" />
      </Field>
      <div className="flex items-center gap-3">
        <SubmitButton variant="ghost">Anular movimiento</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
