import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { metricByKey, metricLight, type MetricValue } from "@/lib/metrics";
import type { PinnedMetric } from "@/lib/db/metrics";
import { formatMoney } from "@/lib/money";
import { formatNumber } from "@/lib/format";
import type { IsoDate } from "@/lib/time";
import type { Thresholds } from "@/lib/okr";
import { StatusLight } from "./status-light";

function format(value: number | null, kind: "count" | "money" | "percent" | "months", currency?: "ARS" | "USD") {
  if (value == null) return "—";
  if (kind === "months") return `${formatNumber(Math.round(value * 10) / 10)} meses`;
  if (kind === "money") return formatMoney(value, currency ?? "ARS", { decimals: false });
  if (kind === "percent") return `${formatNumber(Math.round(value))}%`;
  return formatNumber(value);
}

/** Tarjetas de métricas ancladas: valor, meta, variación y semáforo si hay meta. */
export function MetricCards({ pinned, values, today, thresholds, isAdmin = false }: { pinned: PinnedMetric[]; values: Record<string, MetricValue>; today: IsoDate; thresholds?: Thresholds; isAdmin?: boolean }) {
  const cards = pinned
    .map((p) => ({ p, def: metricByKey(p.metric_key), v: values[p.metric_key] }))
    .filter((c) => c.def && c.v && (isAdmin || !c.def.adminOnly));
  if (cards.length === 0) return null;
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {cards.map(({ p, def, v }, i) => {
        const d = def!;
        const value = v!;
        const light = metricLight(d, value.value, p.target_value, today, thresholds);
        const delta = value.previous != null && value.value != null ? value.value - value.previous : null;
        const better = delta == null || delta === 0 ? null : (delta > 0) === (d.direction === "up");
        const Arrow = delta == null || delta === 0 ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight;
        return (
          <li key={d.key} className="card leaf animate-fade-up stagger flex flex-col gap-2 p-4" style={{ "--i": i } as React.CSSProperties} title={d.help}>
            <p className="text-xs font-semibold text-muted">{d.label}</p>
            <p className="font-display text-3xl leading-none font-bold">
              {value.value == null ? <span className="text-base font-semibold text-muted">Sin datos todavía</span> : format(value.value, d.format, value.currency)}
            </p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              {p.target_value != null && <span>Meta {format(p.target_value, d.format, value.currency)}</span>}
              {delta != null && (
                <span className={`inline-flex items-center gap-0.5 font-semibold ${better == null ? "" : better ? "text-ok" : "text-bad"}`}>
                  <Arrow aria-hidden className="size-3.5" />
                  {delta > 0 ? "+" : d.format === "money" ? "−" : ""}
                  {d.format === "money" ? formatMoney(Math.abs(delta), value.currency ?? "ARS", { decimals: false }) : formatNumber(delta)} <span className="sr-only">contra el período anterior</span>
                </span>
              )}
              {value.note && <span>{value.note}</span>}
            </div>
            {p.target_value != null && <StatusLight light={light} />}
          </li>
        );
      })}
    </ul>
  );
}
