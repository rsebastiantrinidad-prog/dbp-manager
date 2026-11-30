"use client";

import { useState } from "react";
import { saveKeyResultAction, saveObjectiveAction, type FormState } from "@/app/actions/okr";
import { Field, FormMessage, SubmitButton, inputClass, useFormAction } from "@/app/_components/form";
import { KR_TYPE_LABEL, VERTICALS, VERTICAL_LABEL, type Vertical } from "@/lib/okr/forms";


/** Valor a mostrar: lo enviado si hubo error, si no el guardado. */
const pick = (state: FormState, name: string, fallback: string | number | null | undefined) => state.values?.[name] ?? (fallback == null ? "" : String(fallback));

const invalid = (state: FormState, name: string, domId: string) =>
  state.errors[name] ? { "aria-invalid": true, "aria-describedby": `${domId}-error` } : {};

export interface ObjectiveDefaults {
  id?: string;
  title?: string;
  vertical?: Vertical;
  description?: string | null;
  sort?: number;
}

export function ObjectiveForm({ quarter, defaults = {}, idPrefix }: { quarter: string; defaults?: ObjectiveDefaults; idPrefix: string }) {
  const [state, action] = useFormAction(saveObjectiveAction);
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    // La key fuerza a vaciar el formulario de alta después de guardar.
    <form action={action} key={state.n ?? 0} className="grid gap-3 md:grid-cols-[1fr_12rem_6rem]">
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <input type="hidden" name="quarter" value={quarter} />
      <Field label="Objetivo" name={id("title")} error={state.errors.title}>
        <input id={id("title")} name="title" defaultValue={pick(state, "title", defaults.title)} required maxLength={200} className={inputClass} {...invalid(state, "title", id("title"))} />
      </Field>
      <Field label="Vertical" name={id("vertical")} error={state.errors.vertical}>
        <select id={id("vertical")} name="vertical" defaultValue={pick(state, "vertical", defaults.vertical ?? "comercial")} className={inputClass}>
          {VERTICALS.map((v) => (
            <option key={v} value={v}>
              {VERTICAL_LABEL[v]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Orden" name={id("sort")} error={state.errors.sort}>
        <input id={id("sort")} name="sort" type="number" defaultValue={pick(state, "sort", defaults.sort ?? 0)} className={inputClass} />
      </Field>
      <Field label="Descripción (opcional)" name={id("description")} className="md:col-span-3">
        <textarea id={id("description")} name="description" defaultValue={pick(state, "description", defaults.description)} rows={2} className={inputClass} />
      </Field>
      <div className="flex items-center gap-3 md:col-span-3">
        <SubmitButton>{defaults.id ? "Guardar cambios" : "Agregar objetivo"}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export interface KeyResultDefaults {
  id?: string;
  title?: string;
  type?: "numeric" | "yesno" | "auto";
  metric_key?: string | null;
  unit?: string | null;
  start_value?: number | null;
  target_value?: number | null;
  target_date?: string | null;
  sort?: number;
}

export function KeyResultForm({ objectiveId, defaults = {}, idPrefix, metrics = [] }: { objectiveId: string; defaults?: KeyResultDefaults; idPrefix: string; metrics?: { key: string; label: string; group: string }[] }) {
  const [state, action] = useFormAction(saveKeyResultAction);
  const initialType = state.values?.type ?? defaults.type;
  const [type, setType] = useState<"numeric" | "yesno" | "auto">(initialType === "yesno" || initialType === "auto" ? initialType : "numeric");
  // Si el servidor devolvió errores, se vuelve a pintar con lo enviado.
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <form action={action} key={state.n ?? 0} className="grid gap-3 md:grid-cols-6">
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <input type="hidden" name="objective_id" value={objectiveId} />
      <Field label="Key Result" name={id("title")} error={state.errors.title} className="md:col-span-4">
        <input id={id("title")} name="title" defaultValue={pick(state, "title", defaults.title)} required maxLength={200} className={inputClass} {...invalid(state, "title", id("title"))} />
      </Field>
      <Field label="Tipo" name={id("type")} error={state.errors.type} className="md:col-span-1">
        <select id={id("type")} name="type" defaultValue={type} onChange={(e) => setType(e.target.value as "numeric" | "yesno" | "auto")} className={inputClass}>
          <option value="numeric">{KR_TYPE_LABEL.numeric}</option>
          <option value="yesno">{KR_TYPE_LABEL.yesno}</option>
          {metrics.length > 0 && <option value="auto">{KR_TYPE_LABEL.auto}</option>}
        </select>
      </Field>
      <Field label="Orden" name={id("sort")} error={state.errors.sort} className="md:col-span-1">
        <input id={id("sort")} name="sort" type="number" defaultValue={pick(state, "sort", defaults.sort ?? 0)} className={inputClass} />
      </Field>
      {type === "auto" && (
        <Field label="Métrica (el valor se calcula solo)" name={id("metric_key")} error={state.errors.metric_key} className="md:col-span-6">
          <select id={id("metric_key")} name="metric_key" defaultValue={pick(state, "metric_key", defaults.metric_key)} className={inputClass}>
            <option value="">Elegí una métrica</option>
            {[...new Set(metrics.map((m) => m.group))].map((g) => (
              <optgroup key={g} label={g}>
                {metrics.filter((m) => m.group === g).map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
              </optgroup>
            ))}
          </select>
        </Field>
      )}
      {type !== "yesno" ? (
        <>
          <Field label="Valor inicial" name={id("start_value")} error={state.errors.start_value} className="md:col-span-2">
            <input id={id("start_value")} name="start_value" inputMode="decimal" defaultValue={pick(state, "start_value", defaults.start_value)} className={inputClass} {...invalid(state, "start_value", id("start_value"))} />
          </Field>
          <Field label="Meta" name={id("target_value")} error={state.errors.target_value} hint="Puede ser menor que el inicial (bajar algo)." className="md:col-span-2">
            <input id={id("target_value")} name="target_value" inputMode="decimal" defaultValue={pick(state, "target_value", defaults.target_value)} className={inputClass} {...invalid(state, "target_value", id("target_value"))} />
          </Field>
          <Field label="Unidad (opcional)" name={id("unit")} className="md:col-span-2">
            <input id={id("unit")} name="unit" defaultValue={pick(state, "unit", defaults.unit)} placeholder="leads, %, $" className={inputClass} />
          </Field>
        </>
      ) : (
        <Field label="Fecha objetivo (opcional)" name={id("target_date")} error={state.errors.target_date} hint="Si no se carga, es el fin del Q." className="md:col-span-3">
          <input id={id("target_date")} name="target_date" type="date" defaultValue={pick(state, "target_date", defaults.target_date)} className={inputClass} />
        </Field>
      )}
      <div className="flex items-center gap-3 md:col-span-6">
        <SubmitButton>{defaults.id ? "Guardar cambios" : "Agregar Key Result"}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
