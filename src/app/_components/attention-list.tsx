import Link from "next/link";
import { Driver } from "./driver";
import { CalendarX, CircleX, Clock, Gauge, PauseCircle, ShieldAlert, Tag } from "lucide-react";

export type AttentionKind = "kr_red" | "kr_stale" | "followup_overdue" | "stalled" | "resume" | "collection_overdue" | "payment_overdue" | "cap_near" | "cap_months" | "project_late" | "project_unclassified" | "deliverable_overdue" | "risk_high" | "risk_review" | "piece_late" | "piece_unmeasured";

export interface AttentionEntry {
  kind: AttentionKind;
  title: string;
  detail: string;
  href?: string;
  key?: string;
}

const ICON: Record<AttentionKind, { Icon: typeof CircleX; className: string; label: string }> = {
  kr_red: { Icon: CircleX, className: "text-bad", label: "Atrasado" },
  followup_overdue: { Icon: CircleX, className: "text-bad", label: "Vencido" },
  kr_stale: { Icon: Clock, className: "text-warn", label: "Desactualizado" },
  stalled: { Icon: Clock, className: "text-warn", label: "Frenado" },
  resume: { Icon: PauseCircle, className: "text-warn", label: "Para retomar" },
  collection_overdue: { Icon: CircleX, className: "text-bad", label: "Cobro vencido" },
  payment_overdue: { Icon: CircleX, className: "text-bad", label: "Pago vencido" },
  cap_near: { Icon: Gauge, className: "text-warn", label: "Tope cerca" },
  cap_months: { Icon: Gauge, className: "text-warn", label: "Tope cerca" },
  project_late: { Icon: CircleX, className: "text-bad", label: "Proyecto atrasado" },
  project_unclassified: { Icon: Tag, className: "text-warn", label: "Sin clasificar" },
  deliverable_overdue: { Icon: CalendarX, className: "text-bad", label: "Entregable vencido" },
  risk_high: { Icon: ShieldAlert, className: "text-bad", label: "Riesgo alto" },
  risk_review: { Icon: ShieldAlert, className: "text-warn", label: "Riesgo para revisar" },
  piece_late: { Icon: CalendarX, className: "text-bad", label: "Pieza atrasada" },
  piece_unmeasured: { Icon: Clock, className: "text-warn", label: "Pieza sin medir" },
};

/** "Necesitan atención": ícono y texto, nunca solo color. */
export function AttentionList({ items, limit = 8 }: { items: AttentionEntry[]; limit?: number }) {
  if (items.length === 0)
    return (
      <div className="flex flex-col items-center gap-2 text-center">
        <Driver name="festejo" size={240} className="w-48" />
        <p className="text-sm font-semibold">Nada pendiente por ahora.</p>
        <p className="text-xs text-muted">Los Drivers festejan: todo al día.</p>
      </div>
    );
  const row = (a: AttentionEntry, i: number) => {
    const { Icon, className, label } = ICON[a.kind];
    return (
      <li key={a.key ?? `${a.kind}-${a.title}-${i}`} className="flex gap-2">
        <Icon aria-label={label} className={`mt-0.5 size-4 shrink-0 ${className}`} />
        <div className="min-w-0">
          {a.href ? (
            <Link href={a.href} className="text-sm font-semibold hover:underline">
              {a.title}
            </Link>
          ) : (
            <p className="text-sm font-semibold">{a.title}</p>
          )}
          <p className="text-xs text-muted">{a.detail}</p>
        </div>
      </li>
    );
  };
  // Sin scroll interno: los primeros a la vista y el resto en un desplegable.
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">{items.slice(0, limit).map(row)}</ul>
      {items.length > limit && (
        <details>
          <summary className="cursor-pointer text-xs font-semibold text-accent-strong">Ver {items.length - limit} más</summary>
          <ul className="mt-3 flex flex-col gap-3">{items.slice(limit).map((a, i) => row(a, i + limit))}</ul>
        </details>
      )}
    </div>
  );
}
