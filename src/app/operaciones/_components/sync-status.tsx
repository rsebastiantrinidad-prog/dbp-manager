import { TriangleAlert } from "lucide-react";
import type { SyncState } from "@/lib/db/ops";
import { SyncButton } from "./forms";

const fmt = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Cordoba" });

/** Estado de la sincronización con Linear: "desactualizado desde" si la fuente cae (funcional 12.6). */
export function SyncStatus({ sync, hasKey }: { sync: SyncState | null; hasKey: boolean }) {
  const last = sync?.last_sync_at ? fmt.format(new Date(sync.last_sync_at)) : null;
  const failing = sync?.last_error && (!sync.last_sync_at || (sync.last_error_at ?? "") > sync.last_sync_at);
  return (
    <div className="card mb-6 flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
      <div>
        {!hasKey ? (
          <p className="flex items-start gap-2 text-warn">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>
              Falta conectar Linear: cargá <code>LINEAR_API_KEY</code> como Secret del Worker (ver docs/despliegue.md).
              {last && ` Se muestran los datos sincronizados el ${last}`}
            </span>
          </p>
        ) : failing ? (
          <p className="flex items-start gap-2 text-warn">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>
              Desactualizado desde {last ?? "siempre"}: {sync?.last_error}
            </span>
          </p>
        ) : (
          <p className="text-muted">{last ? `Datos de Linear al ${last}` : "Todavía no se sincronizó con Linear."}</p>
        )}
      </div>
      {hasKey && <SyncButton />}
    </div>
  );
}
