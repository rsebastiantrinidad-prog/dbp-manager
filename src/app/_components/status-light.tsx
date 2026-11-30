import { CircleCheck, CircleDashed, CircleX, TriangleAlert } from "lucide-react";
import { LIGHT_LABEL, type Light } from "@/lib/okr";

const STYLE: Record<Light, { className: string; Icon: typeof CircleCheck }> = {
  green: { className: "bg-ok-soft text-ok", Icon: CircleCheck },
  yellow: { className: "bg-warn-bg text-warn", Icon: TriangleAlert },
  red: { className: "bg-bad-soft text-bad", Icon: CircleX },
  neutral: { className: "bg-surface-2 text-muted", Icon: CircleDashed },
};

/** Semáforo: siempre ícono y texto, nunca solo color (funcional, sección 5). */
export function StatusLight({ light, label }: { light: Light; label?: string }) {
  const { className, Icon } = STYLE[light];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${className}`}>
      <Icon aria-hidden className="size-3.5" />
      {label ?? LIGHT_LABEL[light]}
    </span>
  );
}
