"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { addPieceMetricAction, riskStatusAction, saveMarketingSettingsAction, saveRiskAction, saveSectorAction, syncNowAction } from "@/app/actions/work";
import type { FormState } from "@/app/actions/okr";
import { Field, FormMessage, SubmitButton, inputClass, useFormAction } from "@/app/_components/form";
import { VERTICALS, VERTICAL_LABEL } from "@/lib/okr/forms";

const pick = (s: FormState, n: string, d: string | number | null | undefined) => s.values?.[n] ?? (d == null ? "" : String(d));

export function SyncButton() {
  const [state, action] = useFormAction(syncNowAction);
  return (
    <form action={action} key={state.n ?? 0} className="flex flex-wrap items-center gap-3">
      <SubmitButton variant="ghost">
        <span className="inline-flex items-center gap-2">
          <RefreshCw aria-hidden className="size-4" /> Sincronizar ahora
        </span>
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

const LEVELS = [
  { v: 1, l: "1 · Baja" },
  { v: 2, l: "2 · Media" },
  { v: 3, l: "3 · Alta" },
];

export interface RiskDefaults {
  id?: string;
  title?: string;
  description?: string | null;
  project_id?: string | null;
  probability?: number;
  impact?: number;
  owner?: string | null;
  mitigation?: string | null;
  review_date?: string | null;
}

export function RiskForm({ projects, defaults = {} }: { projects: { id: string; name: string }[]; defaults?: RiskDefaults }) {
  const [state, action] = useFormAction(saveRiskAction);
  const p = defaults.id ? `risk-${defaults.id}` : "risk-new";
  const f = (n: keyof RiskDefaults) => pick(state, n, defaults[n] as string | number | null | undefined);
  return (
    <form action={action} key={state.n ?? 0} className="grid gap-3 sm:grid-cols-4">
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <Field label="Riesgo" name={`${p}-title`} error={state.errors.title} className="sm:col-span-4">
        <input id={`${p}-title`} name="title" defaultValue={f("title")} required maxLength={200} className={inputClass} />
      </Field>
      <Field label="Probabilidad" name={`${p}-probability`} error={state.errors.probability}>
        <select id={`${p}-probability`} name="probability" defaultValue={f("probability") || "2"} className={inputClass}>
          {LEVELS.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}
        </select>
      </Field>
      <Field label="Impacto" name={`${p}-impact`} error={state.errors.impact}>
        <select id={`${p}-impact`} name="impact" defaultValue={f("impact") || "2"} className={inputClass}>
          {LEVELS.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}
        </select>
      </Field>
      <Field label="Proyecto (opcional)" name={`${p}-project_id`} error={state.errors.project_id} className="sm:col-span-2">
        <select id={`${p}-project_id`} name="project_id" defaultValue={f("project_id")} className={inputClass}>
          <option value="">Sin proyecto</option>
          {projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </Field>
      <Field label="Responsable" name={`${p}-owner`}>
        <input id={`${p}-owner`} name="owner" defaultValue={f("owner")} className={inputClass} />
      </Field>
      <Field label="Revisar el" name={`${p}-review_date`} error={state.errors.review_date}>
        <input id={`${p}-review_date`} name="review_date" type="date" defaultValue={f("review_date")} className={inputClass} />
      </Field>
      <Field label="Mitigación" name={`${p}-mitigation`} className="sm:col-span-2">
        <input id={`${p}-mitigation`} name="mitigation" defaultValue={f("mitigation")} className={inputClass} />
      </Field>
      <Field label="Descripción" name={`${p}-description`} className="sm:col-span-4">
        <textarea id={`${p}-description`} name="description" rows={2} defaultValue={f("description")} className={inputClass} />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-4">
        <SubmitButton>{defaults.id ? "Guardar cambios" : "Agregar riesgo"}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function RiskStatusForm({ id, status }: { id: string; status: "open" | "mitigated" | "closed" }) {
  const [state, action] = useFormAction(riskStatusAction);
  const [next, setNext] = useState<string>(status === "open" ? "mitigated" : "open");
  return (
    <form action={action} key={state.n ?? 0} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <Field label="Pasar a" name={`rs-${id}`}>
        <select id={`rs-${id}`} name="status" defaultValue={next} onChange={(e) => setNext(e.target.value)} className={inputClass}>
          {status !== "open" && <option value="open">Abierto</option>}
          {status !== "mitigated" && <option value="mitigated">Mitigado</option>}
          {status !== "closed" && <option value="closed">Cerrado</option>}
        </select>
      </Field>
      {next === "closed" && (
        <Field label="Motivo" name={`rs-${id}-reason`} error={state.errors.reason} className="min-w-48 flex-1">
          <input id={`rs-${id}-reason`} name="reason" required className={inputClass} />
        </Field>
      )}
      <SubmitButton variant="ghost">Cambiar</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function PieceMetricForm({ pieceId, today }: { pieceId: string; today: string }) {
  const [state, action] = useFormAction(addPieceMetricAction);
  const f = (n: string, label: string) => (
    <Field label={label} name={`pm-${n}`} error={state.errors[n]}>
      <input id={`pm-${n}`} name={n} inputMode="numeric" defaultValue={pick(state, n, "")} className={inputClass} />
    </Field>
  );
  return (
    <form action={action} key={state.n ?? 0} className="grid gap-3 sm:grid-cols-5 sm:items-end">
      <input type="hidden" name="piece_id" value={pieceId} />
      <Field label="Medido el" name="pm-measured_on" error={state.errors.measured_on}>
        <input id="pm-measured_on" name="measured_on" type="date" max={today} defaultValue={pick(state, "measured_on", today)} className={inputClass} />
      </Field>
      {f("impressions", "Impresiones")}
      {f("reactions", "Reacciones")}
      {f("comments", "Comentarios")}
      {f("shares", "Compartidos")}
      <div className="flex items-center gap-3 sm:col-span-5">
        <SubmitButton>Guardar métricas</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function SectorForm({ focoId, name, vertical, weeklyGoal }: { focoId: string; name: string; vertical: string | null; weeklyGoal: number | null }) {
  const [state, action] = useFormAction(saveSectorAction);
  return (
    <form action={action} key={state.n ?? 0} className="grid gap-3 sm:grid-cols-[1fr_12rem_8rem_auto] sm:items-end">
      <input type="hidden" name="foco_id" value={focoId} />
      <input type="hidden" name="name" value={name} />
      <p className="font-semibold">{name}</p>
      <Field label="Vertical" name={`sec-${focoId}-vertical`} error={state.errors.vertical}>
        <select id={`sec-${focoId}-vertical`} name="vertical" defaultValue={pick(state, "vertical", vertical)} className={inputClass}>
          <option value="">Sin vertical</option>
          {VERTICALS.map((v) => <option key={v} value={v}>{VERTICAL_LABEL[v]}</option>)}
        </select>
      </Field>
      <Field label="Meta semanal" name={`sec-${focoId}-goal`} error={state.errors.weekly_goal}>
        <input id={`sec-${focoId}-goal`} name="weekly_goal" inputMode="numeric" defaultValue={pick(state, "weekly_goal", weeklyGoal)} placeholder="bloques" className={inputClass} />
      </Field>
      <div className="flex items-center gap-2">
        <SubmitButton variant="ghost">Guardar</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function MarketingSettingsForm({ channels, goals, unmeasuredDays, deliverableWindow }: { channels: string[]; goals: Record<string, number>; unmeasuredDays: number; deliverableWindow: number }) {
  const [state, action] = useFormAction(saveMarketingSettingsAction);
  return (
    <form action={action} key={state.n ?? 0} className="grid gap-3 sm:grid-cols-4">
      {channels.map((c) => (
        <Field key={c} label={`Meta semanal · ${c}`} name={`goal-${c}`} error={state.errors[`goal_${c}`]}>
          <input id={`goal-${c}`} name={`goal_${c}`} inputMode="numeric" defaultValue={pick(state, `goal_${c}`, goals[c] ?? 0)} className={inputClass} />
        </Field>
      ))}
      <Field label="Días para marcar una pieza sin medir" name="mk-unmeasured" error={state.errors.unmeasured_days} className="sm:col-span-2">
        <input id="mk-unmeasured" name="unmeasured_days" inputMode="numeric" defaultValue={pick(state, "unmeasured_days", unmeasuredDays)} className={inputClass} />
      </Field>
      <Field label="Ventana de entregables próximos (días)" name="mk-window" error={state.errors.deliverable_window_days} className="sm:col-span-2">
        <input id="mk-window" name="deliverable_window_days" inputMode="numeric" defaultValue={pick(state, "deliverable_window_days", deliverableWindow)} className={inputClass} />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-4">
        <SubmitButton>Guardar</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
