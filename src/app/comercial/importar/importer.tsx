"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CircleCheck, CircleX, TriangleAlert, Upload } from "lucide-react";
import { applyImportAction, previewImportAction, type PreviewResult } from "@/app/actions/import";
import { Driver } from "@/app/_components/driver";

const STATUS_LABEL: Record<string, string> = { active: "Activo", paused: "Pausado", won: "Ganado", lost: "Perdido" };
const FIELD_LABEL: Record<string, string> = {
  external_id: "Id de Scrappy",
  phone: "Teléfono",
  email: "Mail",
  address: "Dirección",
  maps_url: "Maps",
  scrappy_score: "Puntaje",
  scrappy_rating: "Calificación",
  scrappy_reviews: "Reseñas",
};

type Phase = { kind: "idle" } | { kind: "preview"; preview: PreviewResult } | { kind: "applying"; done: number; total: number } | { kind: "done"; created: number; updated: number; skipped: number } | { kind: "error"; message: string };

export function Importer({ stageLabels }: { stageLabels: Record<string, string> }) {
  const [text, setText] = useState<string | null>(null);
  const [filename, setFilename] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [pending, startTransition] = useTransition();

  async function onFile(file: File | undefined) {
    setPhase({ kind: "idle" });
    if (!file) return;
    if (file.size > 900_000) {
      setPhase({ kind: "error", message: "El archivo es demasiado grande. Exportá menos prospectos por vez (filtrá por lista)." });
      return;
    }
    const content = await file.text();
    setText(content);
    setFilename(file.name);
    startTransition(async () => {
      const preview = await previewImportAction(content);
      setPhase(preview.ok ? { kind: "preview", preview } : { kind: "error", message: preview.message ?? "No pudimos leer el archivo." });
    });
  }

  function apply() {
    if (!text || phase.kind !== "preview" || !phase.preview.plan) return;
    const total = phase.preview.plan.create.length + phase.preview.plan.update.length;
    startTransition(async () => {
      let created = 0;
      let updated = 0;
      setPhase({ kind: "applying", done: 0, total });
      // Una tanda por llamada; se corta si una tanda no avanza (evita un bucle).
      for (let i = 0; i < 200; i++) {
        const r = await applyImportAction(text, filename, null);
        if (!r.ok) return setPhase({ kind: "error", message: r.message ?? "No pudimos importar." });
        created += r.created;
        updated += r.updated;
        setPhase({ kind: "applying", done: created + updated, total });
        if (r.remaining === 0) break;
        if (r.created + r.updated === 0) return setPhase({ kind: "error", message: "La importación no avanzó. Lo importado quedó guardado; probá de nuevo." });
      }
      const final = await applyImportAction(text, filename, { created, updated });
      if (!final.ok) return setPhase({ kind: "error", message: final.message ?? "No pudimos registrar la importación." });
      setPhase({ kind: "done", created, updated, skipped: final.skipped - created - updated });
    });
  }

  const plan = phase.kind === "preview" ? phase.preview.plan : undefined;

  return (
    <div className="flex flex-col gap-6">
      <section className="card p-5">
        <label htmlFor="scrappy-file" className="mb-2 block font-semibold">
          Archivo CSV de «Mis prospectos»
        </label>
        <p className="mb-3 text-sm text-muted">
          En Scrappy: Mis prospectos → Exportar → CSV. El archivo se lee en tu navegador y no se guarda: solo se guardan los leads.
        </p>
        <input
          id="scrappy-file"
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => onFile(e.target.files?.[0])}
          disabled={pending}
          className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-4 file:py-2 file:font-semibold file:text-primary-fg"
        />
        {pending && phase.kind === "idle" && <p className="mt-3 text-sm text-muted">Leyendo el archivo…</p>}
      </section>

      {phase.kind === "error" && (
        <p role="alert" className="flex items-center gap-2 rounded-xl bg-bad-soft px-4 py-3 text-sm font-semibold text-bad">
          <CircleX aria-hidden className="size-4" /> {phase.message}
        </p>
      )}

      {plan && (
        <section className="card flex flex-col gap-4 p-5" aria-label="Vista previa">
          <h2 className="font-display text-2xl font-bold tracking-wide">Vista previa</h2>
          <ul className="grid gap-3 sm:grid-cols-3">
            <li className="rounded-xl bg-ok-soft p-3">
              <p className="font-display text-3xl font-bold text-ok">{plan.create.length}</p>
              <p className="text-sm">leads nuevos</p>
            </li>
            <li className="rounded-xl bg-accent-soft p-3">
              <p className="font-display text-3xl font-bold text-accent-ink">{plan.update.length}</p>
              <p className="text-sm">se actualizan</p>
            </li>
            <li className="rounded-xl bg-surface-2 p-3">
              <p className="font-display text-3xl font-bold">{plan.skipped.length}</p>
              <p className="text-sm">se omiten</p>
            </li>
          </ul>
          {plan.warnings.map((w) => (
            <p key={w} className="flex items-start gap-2 text-sm text-warn">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> {w}
            </p>
          ))}
          {plan.newIndustries.length > 0 && (
            <p className="text-sm text-muted">Rubros nuevos que se agregan al catálogo: {plan.newIndustries.map((i) => i.label).join(", ")}.</p>
          )}
          {plan.create.length > 0 && (
            <details open={plan.create.length <= 20}>
              <summary className="cursor-pointer text-sm font-semibold">Nuevos ({plan.create.length})</summary>
              <ul className="mt-2 text-sm">
                {plan.create.map((c) => (
                  <li key={c.line} className="border-b border-line py-1">
                    {c.name} <span className="text-muted">· {stageLabels[c.stage] ?? c.stage} · {STATUS_LABEL[c.status]}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {plan.update.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm font-semibold">Se actualizan ({plan.update.length})</summary>
              <ul className="mt-2 text-sm">
                {plan.update.map((u) => (
                  <li key={u.name} className="border-b border-line py-1">
                    <span className="font-semibold">{u.name}</span>
                    <span className="block text-xs text-muted">
                      {u.changes.map((c) => `${FIELD_LABEL[c.field] ?? c.field}: ${c.from ?? "vacío"} → ${c.to}`).join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {plan.skipped.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm font-semibold">Se omiten ({plan.skipped.length})</summary>
              <ul className="mt-2 text-sm">
                {plan.skipped.map((s) => (
                  <li key={`${s.line}-${s.name}`} className="border-b border-line py-1">
                    Fila {s.line}: {s.name} <span className="text-muted">· {s.reason}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="text-xs text-muted">
            La etapa, el estado y la próxima acción de los leads que ya existen no se tocan: el seguimiento se lleva en el manager.
          </p>
          <div>
            <button
              type="button"
              onClick={apply}
              disabled={pending || plan.create.length + plan.update.length === 0}
              className="press leaf inline-flex items-center gap-2 bg-primary px-4 py-2 font-semibold text-primary-fg disabled:opacity-50"
            >
              <Upload aria-hidden className="size-4" /> Importar {plan.create.length + plan.update.length} cambios
            </button>
          </div>
        </section>
      )}

      {phase.kind === "applying" && (
        <p role="status" className="card p-5 text-sm font-semibold">
          Importando… {phase.done} de {phase.total}
        </p>
      )}

      {phase.kind === "done" && (
        <section role="status" className="card flex flex-col items-start gap-2 p-5 sm:flex-row sm:items-center">
          <div className="flex flex-1 flex-col gap-2">
          <p className="flex items-center gap-2 font-semibold text-ok">
            <CircleCheck aria-hidden className="size-5" /> Importación terminada
          </p>
          <p className="text-sm">
            {phase.created} nuevos, {phase.updated} actualizados y {Math.max(0, phase.skipped)} omitidos.
          </p>
          <Link href="/comercial?tab=leads&origin=scrappy" className="text-sm font-semibold text-accent-strong underline">
            Ver los leads de Scrappy
          </Link>
          </div>
          <Driver name="logro" size={260} className="w-52 shrink-0" />
        </section>
      )}
    </div>
  );
}
