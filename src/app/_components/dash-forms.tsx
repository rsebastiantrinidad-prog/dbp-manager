"use client";

import { useActionState } from "react";
import { saveNoteAction, updateKrAction, type FormState } from "@/app/actions/okr";
import { Field, FormMessage, SubmitButton, inputClass } from "./form";

const INITIAL: FormState = { ok: false, errors: {} };

/** "Actualizar" un KR manual: valor nuevo (numérico) o cumplido (sí/no), con nota opcional. */
export function KrUpdateForm({ id, type, current, isDone, unit }: { id: string; type: "numeric" | "yesno"; current: number | null; isDone: boolean; unit: string | null }) {
  const [state, action] = useActionState(updateKrAction, INITIAL);
  const f = (n: string) => `kr-${id}-${n}`;
  return (
    <form action={action} className="mt-3 grid gap-3 rounded-xl bg-tint p-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
      <input type="hidden" name="id" value={id} />
      {type === "numeric" ? (
        <Field label={`Valor actual${unit ? ` (${unit})` : ""}`} name={f("value")} error={state.errors.value}>
          <input id={f("value")} name="value" inputMode="decimal" required defaultValue={state.values?.value ?? (current == null ? "" : String(current))} className={inputClass} />
        </Field>
      ) : (
        <Field label="Estado" name={f("is_done")}>
          <select id={f("is_done")} name="is_done" defaultValue={isDone ? "1" : "0"} className={inputClass}>
            <option value="0">Sin cumplir</option>
            <option value="1">Cumplido</option>
          </select>
        </Field>
      )}
      <Field label="Nota (opcional)" name={f("note")}>
        <input id={f("note")} name="note" defaultValue={state.ok ? "" : (state.values?.note ?? "")} maxLength={500} className={inputClass} placeholder="Qué cambió" />
      </Field>
      <div className="flex items-center gap-3">
        <SubmitButton>Guardar</SubmitButton>
      </div>
      <div className="sm:col-span-3">
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function WeeklyNoteForm({ weekStart, body }: { weekStart: string; body: string }) {
  const [state, action] = useActionState(saveNoteAction, INITIAL);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="week_start" value={weekStart} />
      <label htmlFor="weekly-note" className="sr-only">
        Notas de la semana
      </label>
      <textarea
        id="weekly-note"
        name="body"
        defaultValue={state.values?.body ?? body}
        rows={5}
        maxLength={20000}
        placeholder="Qué se decidió en la revisión del lunes"
        className={inputClass}
      />
      {state.errors.body && <p className="text-xs font-semibold text-bad">{state.errors.body}</p>}
      <div className="flex items-center gap-3">
        <SubmitButton variant="ghost">Guardar nota</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
