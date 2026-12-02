/**
 * Gráficos del centro de mando (skill dataviz): marcas finas, extremos de 4px
 * redondeados apoyados en la base, 2px de separación entre barras, grilla en
 * línea fina sólida, leyenda con 2 o más series, tooltip por marca y una tabla
 * con los mismos datos para quien no usa el puntero. Sin librerías: SVG/HTML
 * del servidor que toma los colores de los tokens (claro y oscuro).
 */
import type { ReactNode } from "react";

export type SeriesColor = "1" | "2" | "muted";
const FILL: Record<SeriesColor, string> = { "1": "var(--chart-1)", "2": "var(--chart-2)", muted: "var(--chart-muted)" };

/** Máximo "redondo" para el eje, con 3 líneas de grilla. */
function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * p;
}

/** Barra con el extremo de datos redondeado (4px) y la base recta. */
function barPath(x: number, y: number, w: number, h: number, r = 4) {
  if (h <= 0) return "";
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

export function Legend({ items }: { items: { label: string; color: SeriesColor; projected?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="inline-block size-2.5 rounded-sm" style={{ background: i.projected ? undefined : FILL[i.color], backgroundImage: i.projected ? "repeating-linear-gradient(45deg, var(--chart-muted) 0 2px, transparent 2px 5px)" : undefined, border: i.projected ? "1px solid var(--chart-muted)" : undefined }} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

export function DataTable({ caption, head, rows, open = true }: { caption: string; head: string[]; rows: (string | number)[][]; open?: boolean }) {
  return (
    <details className="mt-2 text-xs" open={open}>
      <summary className="cursor-pointer font-semibold text-muted hover:text-foreground">Ver datos</summary>
      <table className="mt-2 w-full">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-left text-muted">
          <tr>{head.map((h, i) => <th key={h} className={`py-1 font-semibold ${i ? "text-right" : ""}`}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={String(r[0])}>{r.map((c, i) => <td key={i} className={`py-1 ${i ? "text-right tabular-nums" : ""}`}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export interface ColumnSeries {
  key: string;
  label: string;
  color: SeriesColor;
  values: (number | null)[];
}

/**
 * Columnas agrupadas sobre una base común. `projectedFrom` marca desde qué
 * categoría los valores son proyección (textura en gris); `target` dibuja una
 * línea de meta. Un solo eje.
 */
export function ColumnChart({
  categories,
  series,
  format,
  projectedFrom,
  target,
  caption,
  height = 190,
}: {
  categories: string[];
  series: ColumnSeries[];
  format: (n: number) => string;
  projectedFrom?: number;
  target?: { value: number; label: string };
  caption: string;
  height?: number;
}) {
  const W = 640;
  const H = height;
  const left = 64;
  const bottom = 26;
  const top = 10;
  const plotH = H - bottom - top;
  const plotW = W - left - 6;
  const max = niceMax(Math.max(target?.value ?? 0, ...series.flatMap((s) => s.values.map((v) => v ?? 0))));
  const band = plotW / categories.length;
  const barW = Math.min(24, (band * 0.62 - (series.length - 1) * 2) / series.length);
  const groupW = barW * series.length + (series.length - 1) * 2;
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={caption}>
        <defs>
          <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="5" fill="var(--chart-track)" />
            <line x1="0" y1="0" x2="0" y2="5" stroke="var(--chart-muted)" strokeWidth="2" />
          </pattern>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={W - 6} y1={y(t)} y2={y(t)} stroke="var(--chart-grid)" strokeWidth="1" />
            <text x={left - 8} y={y(t) + 4} textAnchor="end" fontSize="13" fill="var(--muted)">
              {format(t)}
            </text>
          </g>
        ))}
        {categories.map((c, ci) => {
          const projected = projectedFrom != null && ci >= projectedFrom;
          const gx = left + ci * band + (band - groupW) / 2;
          const tip = [c + (projected ? " (proyección)" : ""), ...series.map((s) => `${s.values[ci] == null ? "—" : format(s.values[ci]!)}|${s.label}`)].join("\n");
          return (
            <g key={c} data-tip={tip}>
              <rect x={left + ci * band} y={top} width={band} height={plotH} fill="transparent" />
              {series.map((s, si) => {
                const v = s.values[ci] ?? 0;
                return (
                  <path
                    key={s.key}
                    d={barPath(gx + si * (barW + 2), y(v), barW, Math.max(0, y(0) - y(v)))}
                    fill={projected ? "url(#hatch)" : FILL[s.color]}
                    stroke={projected ? FILL[s.color] : "none"}
                    strokeWidth={projected ? 1 : 0}
                  />
                );
              })}
              <text x={left + ci * band + band / 2} y={H - 6} textAnchor="middle" fontSize="13" fill="var(--muted)">
                {c}
              </text>
            </g>
          );
        })}
        {target && target.value > 0 && (
          <g>
            <line x1={left} x2={W - 6} y1={y(target.value)} y2={y(target.value)} stroke="var(--violet)" strokeWidth="1.5" />
            <text x={W - 8} y={y(target.value) - 5} textAnchor="end" fontSize="13" fontWeight="700" fill="var(--violet-ink)">
              {target.label}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

/** Línea de tendencia mínima con el punto final marcado (para una cifra protagonista). */
export function Sparkline({ values, labels, format, caption, tall = false }: { values: number[]; labels: string[]; format: (n: number) => string; caption: string; tall?: boolean }) {
  const W = 240;
  const H = 56;
  const pad = 6;
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 1);
  const x = (i: number) => pad + (i * (W - 2 * pad)) / Math.max(1, values.length - 1);
  const y = (v: number) => pad + (H - 2 * pad) * (1 - (v - min) / (max - min || 1));
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("");
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} className={`${tall ? "h-48" : "h-14"} w-full`} role="img" aria-label={caption} preserveAspectRatio="none">
        <path d={`${d}L${x(values.length - 1)},${H}L${x(0)},${H}Z`} fill="var(--chart-1)" opacity="0.12" />
        <path d={d} fill="none" stroke="var(--chart-1)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {values.map((v, i) => (
          <rect key={labels[i]} x={x(i) - (W / values.length) / 2} y={0} width={W / values.length} height={H} fill="transparent" data-tip={`${format(v)}|${labels[i]}`} />
        ))}
      </svg>
    </div>
  );
}

/** Lista de barras alineadas (una sola tinta): ranking o razones contra un máximo. */
export function BarList({ rows, format, color = "1" }: { rows: { label: string; value: number; hint?: string }[]; format: (n: number) => string; color?: SeriesColor }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="chart flex flex-col gap-2">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[8rem_1fr_3.5rem] items-center gap-3 text-sm" data-tip={`${format(r.value)}|${r.label}${r.hint ? `\n${r.hint}` : ""}`}>
          <span className="truncate">{r.label}</span>
          <span className="h-2.5 rounded-full bg-chart-track">
            <span className="block h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: FILL[color], minWidth: r.value ? 4 : 0 }} />
          </span>
          <span className="text-right font-semibold tabular-nums">{format(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Embudo: una barra por etapa (largo = leads que llegaron) y, entre etapas, la
 * conversión a la siguiente. Etapas ordenadas: una sola tinta.
 */
export function Funnel({ steps, caption }: { steps: { label: string; value: number; detail?: string; conversion: number | null }[]; caption: string }) {
  const max = Math.max(1, ...steps.map((s) => s.value));
  return (
    <ol className="chart flex flex-col" aria-label={caption}>
      {steps.map((s, i) => (
        <li key={s.label}>
          <div className="grid grid-cols-[8.5rem_1fr_6rem] items-center gap-3 text-sm" data-tip={`${s.value}|leads · ${s.label}${s.detail ? `\n${s.detail}` : ""}`}>
            <span className="font-semibold">{s.label}</span>
            <span className="flex h-7 items-center">
              <span
                className="block h-full rounded-md"
                style={{ width: `${Math.max(s.value ? 6 : 0, (s.value / max) * 100)}%`, background: "var(--chart-1)", opacity: 1 - i * 0.12 }}
              />
            </span>
            <span className="text-right">
              <span className="font-display text-xl font-bold">{s.value}</span>
              {s.detail && <span className="block text-[11px] text-muted">{s.detail}</span>}
            </span>
          </div>
          {i < steps.length - 1 && (
            <div className="ml-[9.25rem] py-0.5 text-[11px] font-semibold text-muted">
              ↓ {s.conversion == null ? "sin datos" : `${Math.round(s.conversion)}% avanza`}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Barra segmentada alta contra un objetivo (cobertura): partes con su monto y una marca de meta. */
export function CoverageBar({ parts, target, format, caption }: { parts: { label: string; value: number; color: SeriesColor }[]; target: number; format: (n: number) => string; caption: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const scale = Math.max(total, target, 1) * 1.08;
  return (
    <div className="chart" role="img" aria-label={caption}>
      <div className="relative h-7 w-full rounded-md bg-chart-track">
        <div className="flex h-full gap-[2px]">
          {parts.map((p) => (
            <div key={p.label} className="h-full first:rounded-l-md last:rounded-r-md" style={{ width: `${(p.value / scale) * 100}%`, background: FILL[p.color] }} data-tip={`${format(p.value)}|${p.label}`} />
          ))}
        </div>
        {target > 0 && (
          <div className="absolute -top-1.5 -bottom-1.5 w-[2px] bg-foreground" style={{ left: `${(target / scale) * 100}%` }} data-tip={`${format(target)}|a cubrir`}>
            <span className="absolute -top-5 -translate-x-1/2 text-[11px] font-bold whitespace-nowrap">Meta</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Tarjeta de gráfico: título como pregunta, cifra opcional y cuerpo. */
export function ChartCard({ title, question, figure, children, className = "", action }: { title: string; question?: string; figure?: ReactNode; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={`card flex flex-col gap-4 p-5 ${className}`}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl leading-tight font-bold tracking-wide">{title}</h2>
          {question && <p className="text-xs text-muted">{question}</p>}
        </div>
        {action}
      </header>
      {figure}
      {children}
    </section>
  );
}

/** Minibarras para una tarjeta compacta: una tinta, la última resaltada. */
export function MiniBars({ values, color = "1", labels, format }: { values: number[]; color?: SeriesColor; labels?: string[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...values);
  return (
    <span className="flex h-12 items-end gap-1" aria-hidden>
      {values.map((v, i) => (
        <span
          key={i}
          className="flex-1 rounded-t-[3px]"
          style={{ height: `${Math.max(v ? 8 : 3, (v / max) * 100)}%`, background: v ? FILL[color] : "var(--chart-track)", opacity: i === values.length - 1 ? 1 : 0.55 }}
          title={labels && format ? `${labels[i]}: ${format(v)}` : undefined}
        />
      ))}
    </span>
  );
}

/** Medidor fino contra un máximo (por ejemplo, cobertura o avance). */
export function MiniMeter({ value, max, color = "1" }: { value: number; max: number; color?: SeriesColor }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <span className="block h-2 w-full rounded-full bg-chart-track" aria-hidden>
      <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${pct}%`, background: FILL[color] }} />
    </span>
  );
}
