"use client";

import { useActionState, useState } from "react";
import { addInteractionAction, anonymizeAction, changeStageAction, pauseAction, saveLeadAction } from "@/app/actions/leads";
import type { FormState } from "@/app/actions/okr";
import { Field, FormMessage, SubmitButton, inputClass } from "@/app/_components/form";
import { INTERACTION_LABEL, INTERACTION_TYPES, PRIORITY_LABEL, type CatalogOption, type Stage } from "@/lib/commercial";

const INITIAL: FormState = { ok: false, errors: {} };
type Defaults = Record<string, string | number | null | undefined>;

const pick = (state: FormState, name: string, fallback: string | number | null | undefined) => state.values?.[name] ?? (fallback == null ? "" : String(fallback));

function Input({ state, name, label, defaults, prefix, className, ...rest }: { state: FormState; name: string; label: string; defaults: Defaults; prefix: string; className?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = `${prefix}-${name}`;
  return (
    <Field label={label} name={id} error={state.errors[name]} className={className}>
      <input
        id={id}
        name={name}
        defaultValue={pick(state, name, defaults[name])}
        className={inputClass}
        aria-invalid={state.errors[name] ? true : undefined}
        aria-describedby={state.errors[name] ? `${id}-error` : undefined}
        {...rest}
      />
    </Field>
  );
}

function Select({ state, name, label, defaults, prefix, options, empty, className }: { state: FormState; name: string; label: string; defaults: Defaults; prefix: string; options: CatalogOption[]; empty?: string; className?: string }) {
  const id = `${prefix}-${name}`;
  return (
    <Field label={label} name={id} error={state.errors[name]} className={className}>
      <select id={id} name={name} defaultValue={pick(state, name, defaults[name])} className={inputClass} aria-invalid={state.errors[name] ? true : undefined}>
        {empty != null && <option value="">{empty}</option>}
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** Alta y edición de un lead. Alcanza con empresa o contacto, y el origen. */
export function LeadForm({ leadId, defaults = {}, stages, origins, industries }: { leadId?: string; defaults?: Defaults; stages: Stage[]; origins: CatalogOption[]; industries: CatalogOption[] }) {
  const [state, action] = useActionState(saveLeadAction, INITIAL);
  const p = leadId ? `lead-${leadId}` : "lead-new";
  const common = { state, defaults, prefix: p };
  return (
    <form action={action} key={leadId ? undefined : (state.savedAt ?? 0)} className="grid gap-3 sm:grid-cols-2">
      {leadId && <input type="hidden" name="lead_id" value={leadId} />}
      <Input {...common} name="company" label="Empresa" maxLength={200} />
      <Input {...common} name="contact_name" label="Contacto" maxLength={200} />
      <Select {...common} name="origin_key" label="Origen (obligatorio)" options={origins} empty="Elegí el origen" />
      <Input {...common} name="origin_detail" label="Detalle del origen" placeholder="Quién lo derivó, qué evento" />
      {!leadId && (
        <Select {...common} name="stage_key" label="Etapa" options={stages.filter((s) => !s.is_terminal)} />
      )}
      <Select {...common} name="industry_key" label="Rubro" options={industries} empty="Sin rubro" />
      <div className="grid grid-cols-[1fr_6rem] gap-2">
        <Input {...common} name="value_amount" label="Valor estimado" inputMode="decimal" placeholder="1.500.000" />
        <Select {...common} name="value_currency" label="Moneda" options={[{ key: "ARS", label: "Pesos" }, { key: "USD", label: "Dólares" }]} />
      </div>
      <Input {...common} name="probability" label="Probabilidad propia (%)" inputMode="numeric" placeholder="La de la etapa" />
      <Input {...common} name="next_action_date" label="Próxima acción: fecha" type="date" />
      <Input {...common} name="next_action_text" label="Próxima acción: qué" placeholder="Llamar para agendar reunión" />
      <details className="sm:col-span-2" open={Boolean(leadId)}>
        <summary className="cursor-pointer text-sm font-semibold text-accent-strong">Más datos</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Input {...common} name="role" label="Cargo" />
          <Input {...common} name="phone" label="Teléfono" type="tel" />
          <Input {...common} name="email" label="Mail" type="email" />
          <Select {...common} name="priority" label="Prioridad" options={Object.entries(PRIORITY_LABEL).map(([key, label]) => ({ key, label }))} empty="Sin prioridad" />
          <Input {...common} name="tags" label="Etiquetas (separadas por coma)" className="sm:col-span-2" />
          <Input {...common} name="address" label="Dirección" />
          <Input {...common} name="maps_url" label="Enlace de Google Maps" type="url" placeholder="https://" />
          <Field label="Dolor detectado" name={`${p}-pain`} className="sm:col-span-2">
            <textarea id={`${p}-pain`} name="pain" rows={3} defaultValue={pick(state, "pain", defaults.pain)} className={inputClass} />
          </Field>
          <Field label="Notas" name={`${p}-notes`} className="sm:col-span-2">
            <textarea id={`${p}-notes`} name="notes" rows={4} defaultValue={pick(state, "notes", defaults.notes)} className={inputClass} />
          </Field>
        </div>
      </details>
      <div className="flex items-center gap-3 sm:col-span-2">
        <SubmitButton>{leadId ? "Guardar cambios" : "Dar de alta"}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function InteractionForm({ leadId, today }: { leadId: string; today: string }) {
  const [state, action] = useActionState(addInteractionAction, INITIAL);
  const p = `int-${leadId}`;
  const common = { state, defaults: { date: today, type: "call" }, prefix: p };
  return (
    <form action={action} key={state.savedAt ?? 0} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="lead_id" value={leadId} />
      <Input {...common} name="date" label="Fecha" type="date" max={today} />
      <Select {...common} name="type" label="Tipo" options={INTERACTION_TYPES.map((t) => ({ key: t, label: INTERACTION_LABEL[t] }))} />
      <Field label="Resumen" name={`${p}-summary`} className="sm:col-span-2">
        <textarea id={`${p}-summary`} name="summary" rows={2} defaultValue={pick(state, "summary", "")} className={inputClass} />
      </Field>
      <Input {...common} name="next_action_date" label="Próxima acción: fecha" type="date" />
      <Input {...common} name="next_action_text" label="Próxima acción: qué" />
      <div className="flex items-center gap-3 sm:col-span-2">
        <SubmitButton>Registrar interacción</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function StageForm({ leadId, current, stages }: { leadId: string; current: string; stages: Stage[] }) {
  const [state, action] = useActionState(changeStageAction, INITIAL);
  const [stage, setStage] = useState(current);
  const lost = stages.find((s) => s.key === stage);
  const needsReason = Boolean(lost?.is_terminal) && (lost?.probability ?? 0) === 0;
  const p = `stage-${leadId}`;
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="lead_id" value={leadId} />
      <Field label="Etapa" name={`${p}-key`} error={state.errors.stage_key}>
        <select id={`${p}-key`} name="stage_key" value={stage} onChange={(e) => setStage(e.target.value)} className={inputClass}>
          {stages.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
      </Field>
      {needsReason && (
        <Field label="Motivo" name={`${p}-reason`} error={state.errors.lost_reason} className="min-w-48 flex-1">
          <input id={`${p}-reason`} name="lost_reason" defaultValue={pick(state, "lost_reason", "")} required className={inputClass} />
        </Field>
      )}
      <SubmitButton variant="ghost">Cambiar etapa</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function PauseForm({ leadId, paused, today }: { leadId: string; paused: boolean; today: string }) {
  const [state, action] = useActionState(pauseAction, INITIAL);
  const p = `pause-${leadId}`;
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="lead_id" value={leadId} />
      {paused ? (
        <input type="hidden" name="action" value="resume" />
      ) : (
        <Field label="Retomar el" name={`${p}-until`} error={state.errors.paused_until}>
          <input id={`${p}-until`} name="paused_until" type="date" min={today} required className={inputClass} />
        </Field>
      )}
      <SubmitButton variant="ghost">{paused ? "Retomar ahora" : "Pausar"}</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function AnonymizeForm({ leadId }: { leadId: string }) {
  const [state, action] = useActionState(anonymizeAction, INITIAL);
  const id = `anon-${leadId}`;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="lead_id" value={leadId} />
      <p className="text-sm text-muted">
        Para un pedido de supresión del titular (Ley 25.326). Se vacían empresa, contacto, teléfono, mail, dirección, notas y los
        resúmenes de las interacciones, también en el historial de cambios. Se conservan fechas, etapas y tipos de interacción.
        <strong className="text-bad"> No se puede deshacer.</strong>
      </p>
      <Field label="Escribí ANONIMIZAR para confirmar" name={id} error={state.errors.confirm}>
        <input id={id} name="confirm" autoComplete="off" className={inputClass} aria-invalid={state.errors.confirm ? true : undefined} />
      </Field>
      <div className="flex items-center gap-3">
        <SubmitButton variant="ghost">Anonimizar lead</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
