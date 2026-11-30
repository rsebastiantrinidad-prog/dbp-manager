import type { Light } from "@/lib/okr";

const FILL: Record<Light, string> = {
  green: "bg-ok",
  yellow: "bg-warn",
  red: "bg-bad",
  neutral: "bg-muted",
};

/** Barra de avance con la marca del ritmo esperado del Q. */
export function ProgressBar({ value, pace, light, label }: { value: number | null; pace?: number; light: Light; label: string }) {
  const v = value == null ? 0 : Math.round(value);
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value == null ? undefined : v}
        className="relative h-2 flex-1 overflow-hidden rounded-full bg-surface-2"
      >
        <div className={`h-full rounded-full ${FILL[light]} transition-[width] duration-500`} style={{ width: `${v}%` }} />
        {pace != null && (
          <div aria-hidden className="absolute top-0 h-full w-0.5 bg-foreground/40" style={{ left: `${Math.round(pace)}%` }} title="Ritmo esperado" />
        )}
      </div>
      <span className="font-display w-12 text-right text-xl leading-none font-bold">{value == null ? "—" : `${v}%`}</span>
    </div>
  );
}
