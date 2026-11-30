import Link from "next/link";
import { CircleX, Clock, Gauge, PauseCircle } from "lucide-react";

export type AttentionKind = "kr_red" | "kr_stale" | "followup_overdue" | "stalled" | "resume" | "collection_overdue" | "payment_overdue" | "cap_near" | "cap_months";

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
};

/** "Necesitan atención": ícono y texto, nunca solo color. */
export function AttentionList({ items, limit = 12 }: { items: AttentionEntry[]; limit?: number }) {
  if (items.length === 0) return <p className="text-sm text-muted">Nada pendiente por ahora.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {items.slice(0, limit).map((a, i) => {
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
      })}
      {items.length > limit && <li className="text-xs text-muted">Y {items.length - limit} más.</li>}
    </ul>
  );
}
