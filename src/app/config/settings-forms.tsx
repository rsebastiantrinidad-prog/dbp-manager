"use client";

import { useActionState } from "react";
import { savePinnedAction } from "@/app/actions/leads";
import { saveSettingsAction } from "@/app/actions/settings";
import type { FormState } from "@/app/actions/okr";
import { Field, FormMessage, SubmitButton, inputClass } from "@/app/_components/form";

const INITIAL: FormState = { ok: false, errors: {} };

export interface SettingsDefaults {
  reference_rate_usd_ars: number | null;
  weekly_worked_leads_goal: number;
  lead_stalled_days: number;
  kr_stale_days: number;
  yesno_warning_days: number;
  threshold_yellow: number;
  threshold_red: number;
}

const FIELDS: { name: keyof SettingsDefaults; label: string; hint?: string }[] = [
  { name: "reference_rate_usd_ars", label: "Cotización de referencia (pesos por dólar)", hint: "Para sumar montos en dólares al pipeline. Se carga a mano." },
  { name: "weekly_worked_leads_goal", label: "Meta semanal de leads trabajados" },
  { name: "lead_stalled_days", label: "Días sin interacción para marcar un lead frenado" },
  { name: "kr_stale_days", label: "Días sin actualizar para marcar un KR manual" },
  { name: "yesno_warning_days", label: "Días antes del vencimiento para avisar un KR sí/no" },
  { name: "threshold_yellow", label: "Semáforo: brecha máxima en verde (puntos)" },
  { name: "threshold_red", label: "Semáforo: brecha máxima en amarillo (puntos)" },
];

export function SettingsForm({ defaults }: { defaults: SettingsDefaults }) {
  const [state, action] = useActionState(saveSettingsAction, INITIAL);
  return (
    <form action={action} className="grid gap-3 md:grid-cols-2">
      {FIELDS.map((f) => (
        <Field key={f.name} label={f.label} name={`set-${f.name}`} error={state.errors[f.name]} hint={f.hint}>
          <input
            id={`set-${f.name}`}
            name={f.name}
            inputMode="decimal"
            defaultValue={state.values?.[f.name] ?? (defaults[f.name] == null ? "" : String(defaults[f.name]))}
            className={inputClass}
            aria-invalid={state.errors[f.name] ? true : undefined}
          />
        </Field>
      ))}
      <div className="flex items-center gap-3 md:col-span-2">
        <SubmitButton>Guardar ajustes</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export interface PinnedRow {
  key: string;
  label: string;
  help: string;
  format: "count" | "money" | "percent";
  pinned: boolean;
  sort: number;
  /** Meta en unidades (los montos, en pesos o dólares, no en centavos). */
  target: number | null;
}

export function PinnedMetricsForm({ rows, max }: { rows: PinnedRow[]; max: number }) {
  const [state, action] = useActionState(savePinnedAction, INITIAL);
  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th className="py-1 font-semibold">Anclar</th>
              <th className="py-1 font-semibold">Métrica</th>
              <th className="py-1 font-semibold">Orden</th>
              <th className="py-1 font-semibold">Meta</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="py-2">
                  <input type="checkbox" name={`pin_${r.key}`} value="1" defaultChecked={r.pinned} aria-label={`Anclar ${r.label}`} className="size-4" />
                </td>
                <td className="py-2">
                  <p className="font-semibold">{r.label}</p>
                  <p className="text-xs text-muted">{r.help}</p>
                </td>
                <td className="w-20 py-2">
                  <input name={`sort_${r.key}`} type="number" defaultValue={r.sort} aria-label={`Orden de ${r.label}`} className={inputClass} />
                </td>
                <td className="w-36 py-2">
                  <input
                    name={`target_${r.key}`}
                    inputMode="decimal"
                    defaultValue={r.target ?? ""}
                    placeholder={r.format === "percent" ? "%" : r.format === "money" ? "Monto" : "Sin meta"}
                    aria-label={`Meta de ${r.label}`}
                    className={inputClass}
                    aria-invalid={state.errors[`target_${r.key}`] ? true : undefined}
                  />
                  {state.errors[`target_${r.key}`] && <p className="text-xs font-semibold text-bad">{state.errors[`target_${r.key}`]}</p>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {state.errors.pinned && <p className="text-sm font-semibold text-bad">{state.errors.pinned}</p>}
      <p className="text-xs text-muted">Hasta {max} tarjetas. Sin meta, la tarjeta no lleva semáforo.</p>
      <div className="flex items-center gap-3">
        <SubmitButton>Guardar métricas</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
