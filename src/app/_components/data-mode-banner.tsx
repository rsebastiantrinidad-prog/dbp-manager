import type { DataMode } from "@/lib/db";

/** Franja fija cuando no se trabaja sobre la base real (spec técnico, sección 5). */
export function DataModeBanner({ mode }: { mode: DataMode }) {
  if (mode === "real") return null;
  return (
    <div role="status" className="bg-warn-bg px-4 py-1.5 text-center text-xs font-semibold text-warn">
      {mode === "mock" ? "Datos de ejemplo" : "Desarrollo local · datos inventados"}
    </div>
  );
}
