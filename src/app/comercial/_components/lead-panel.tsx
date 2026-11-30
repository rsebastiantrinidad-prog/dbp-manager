import Link from "next/link";
import { X } from "lucide-react";
import { getLeadDetail } from "@/lib/db/leads";
import { INTERACTION_LABEL, PRIORITY_LABEL, STATUS_LABEL, leadName, leadProbability, type CatalogOption, type Stage } from "@/lib/commercial";
import { formatMoney } from "@/lib/money";
import { formatShortDate } from "@/lib/format";
import type { IsoDate } from "@/lib/time";
import { AnonymizeForm, InteractionForm, LeadForm, PauseForm, StageForm } from "./lead-forms";

function Panel({ title, closeHref, children }: { title: string; closeHref: string; children: React.ReactNode }) {
  return (
    <aside
      aria-label={title}
      className="animate-fade-in fixed inset-y-0 right-0 z-40 flex w-full max-w-xl flex-col border-l border-line bg-surface shadow-2xl"
    >
      <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 className="font-display truncate text-2xl font-bold tracking-wide">{title}</h2>
        <Link href={closeHref} className="press grid size-9 place-items-center rounded-full hover:bg-surface-2" aria-label="Cerrar">
          <X aria-hidden className="size-5" />
        </Link>
      </header>
      <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
    </aside>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{children ?? "—"}</dd>
    </div>
  );
}

function Section({ title, children, open = false }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="border-t border-line py-3">
      <summary className="cursor-pointer font-semibold">{title}</summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

export function NewLeadPanel({ closeHref, stages, origins, industries }: { closeHref: string; stages: Stage[]; origins: CatalogOption[]; industries: CatalogOption[] }) {
  return (
    <Panel title="Nuevo lead" closeHref={closeHref}>
      <p className="mb-4 text-sm text-muted">Alcanza con la empresa o el contacto y el origen. El resto se completa después.</p>
      <LeadForm stages={stages} origins={origins} industries={industries} />
    </Panel>
  );
}

/** Ficha del lead en un panel lateral, sin salir de la lista (funcional 13.5). */
export async function LeadPanel({
  id,
  closeHref,
  today,
  stages,
  origins,
  industries,
  isAdmin,
}: {
  id: string;
  isAdmin: boolean;
  closeHref: string;
  today: IsoDate;
  stages: Stage[];
  origins: CatalogOption[];
  industries: CatalogOption[];
}) {
  const detail = await getLeadDetail(id);
  if (!detail) {
    return (
      <Panel title="Lead no encontrado" closeHref={closeHref}>
        <p className="text-sm text-muted">El lead no existe o fue dado de baja.</p>
      </Panel>
    );
  }
  const { lead, interactions, history } = detail;
  const label = (list: CatalogOption[], key: string | null) => (key ? (list.find((o) => o.key === key)?.label ?? key) : null);
  const stageLabel = (key: string | null) => (key ? (stages.find((s) => s.key === key)?.label ?? key) : "—");
  const tags = (() => {
    try {
      return JSON.parse(lead.tags) as string[];
    } catch {
      return [];
    }
  })();
  const open = lead.status === "active" || lead.status === "paused";

  return (
    <Panel title={leadName(lead)} closeHref={closeHref}>
      <p className="mb-4 flex flex-wrap gap-2 text-sm">
        <span className="rounded-full bg-primary px-3 py-1 font-semibold text-primary-fg">{stageLabel(lead.stage_key)}</span>
        <span className="rounded-full bg-surface-2 px-3 py-1 font-semibold">
          {STATUS_LABEL[lead.status]}
          {lead.status === "paused" && lead.paused_until ? ` hasta el ${formatShortDate(lead.paused_until)}` : ""}
        </span>
        {lead.anonymized_at && <span className="rounded-full bg-warn-bg px-3 py-1 font-semibold text-warn">Anonimizado</span>}
      </p>

      <dl className="mb-4">
        <Row label="Próxima acción">
          {lead.next_action_date ? (
            <span className={lead.next_action_date < today && lead.status === "active" ? "font-semibold text-bad" : ""}>
              {formatShortDate(lead.next_action_date)}
              {lead.next_action_text ? ` · ${lead.next_action_text}` : ""}
            </span>
          ) : (
            lead.next_action_text
          )}
        </Row>
        <Row label="Valor estimado">
          {lead.value_amount != null && lead.value_currency ? `${formatMoney(lead.value_amount, lead.value_currency)} · ${leadProbability(lead, stages)}%` : "Sin valor (no suma al pipeline)"}
        </Row>
        <Row label="Origen">
          {label(origins, lead.origin_key)}
          {lead.origin_detail ? ` · ${lead.origin_detail}` : ""}
        </Row>
        <Row label="Rubro">{label(industries, lead.industry_key)}</Row>
        <Row label="Contacto">{[lead.contact_name, lead.role].filter(Boolean).join(" · ") || null}</Row>
        <Row label="Teléfono">{lead.phone}</Row>
        <Row label="Mail">{lead.email}</Row>
        {lead.lost_reason && <Row label="Motivo de pérdida">{lead.lost_reason}</Row>}
        {lead.pain && <Row label="Dolor detectado">{lead.pain}</Row>}
        {lead.notes && (
          <Row label="Notas">
            <span className="whitespace-pre-line">{lead.notes}</span>
          </Row>
        )}
        {lead.priority && <Row label="Prioridad">{PRIORITY_LABEL[lead.priority]}</Row>}
        {tags.length > 0 && <Row label="Etiquetas">{tags.join(", ")}</Row>}
        {lead.address && <Row label="Dirección">{lead.address}</Row>}
        {lead.maps_url && (
          <Row label="Maps">
            <a href={lead.maps_url} target="_blank" rel="noreferrer noopener" className="text-accent-strong underline">
              Abrir en Google Maps
            </a>
          </Row>
        )}
        {lead.scrappy_score != null && (
          <Row label="Scrappy">
            Puntaje {lead.scrappy_score} · {lead.scrappy_rating ?? "—"} ★ · {lead.scrappy_reviews ?? 0} reseñas
          </Row>
        )}
      </dl>

      {!lead.anonymized_at && (
        <>
          <Section title="Registrar interacción" open={open}>
            <InteractionForm leadId={lead.id} today={today} />
          </Section>
          <Section title="Cambiar etapa">
            <StageForm leadId={lead.id} current={lead.stage_key} stages={stages} />
          </Section>
          {open && (
            <Section title={lead.status === "paused" ? "Retomar" : "Pausar"}>
              <PauseForm leadId={lead.id} paused={lead.status === "paused"} today={today} />
            </Section>
          )}
          <Section title="Editar datos">
            <LeadForm
              leadId={lead.id}
              defaults={{
                ...lead,
                value_amount: lead.value_amount != null ? lead.value_amount / 100 : null,
                tags: tags.join(", "),
              }}
              stages={stages}
              origins={origins}
              industries={industries}
            />
          </Section>
          {isAdmin && (
            <Section title="Anonimizar (pedido de supresión)">
              <AnonymizeForm leadId={lead.id} />
            </Section>
          )}
        </>
      )}

      <section className="border-t border-line pt-3">
        <h3 className="mb-2 font-semibold">Interacciones</h3>
        {interactions.length === 0 ? (
          <p className="text-sm text-muted">Todavía no hay interacciones.</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {interactions.map((i) => (
              <li key={i.id} className="rounded-xl bg-tint p-3 text-sm">
                <p className="font-semibold">
                  {INTERACTION_LABEL[i.type]} · {formatShortDate(i.at)}
                </p>
                {i.summary && <p className="mt-1 whitespace-pre-line text-muted">{i.summary}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="mt-4 border-t border-line pt-3">
        <h3 className="mb-2 font-semibold">Historial de etapas</h3>
        <ol className="flex flex-col gap-1 text-sm text-muted">
          {history.map((h, i) => (
            <li key={`${h.at}-${i}`}>
              {formatShortDate(h.at)}: {h.from_stage ? `${stageLabel(h.from_stage)} → ` : "Alta en "}
              {stageLabel(h.to_stage)}
            </li>
          ))}
        </ol>
      </section>
    </Panel>
  );
}
